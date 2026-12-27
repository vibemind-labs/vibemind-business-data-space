import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KALENDER_TEXT, KalenderView } from './kalender-view'
import { KonzeptLesefassung } from './konzept-lesefassung'

const FLAECHE = { x: 272, y: 120, width: 900, height: 600 }
let calls: Array<[string, unknown]> = []
let stand: ((e: { stand: string }) => void) | null = null
let antwort: () => Promise<unknown> = async () => ({ ok: true })

beforeEach(() => {
  calls = []
  stand = null
  antwort = async () => ({ ok: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.testid === 'kalender-flaeche' ? new DOMRect(272, 120, 900, 600) : new DOMRect()
  })
  Object.assign(window, {
    ipc: {
      invoke: (c: string, a: unknown) => { calls.push([c, a]); return antwort() },
      on: (c: string, fn: (e: { stand: string }) => void) => {
        calls.push(['on', c])
        stand = fn
        return () => { stand = null }
      },
      send: () => {},
    },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (window as unknown as { ipc?: unknown }).ipc
})
const melde = (s: string) => act(() => stand?.({ stand: s }))

describe('KalenderView', () => {
  it('hört erst zu, meldet dann die Fläche, und beim Verlassen „weg"', async () => {
    const { unmount } = render(<KalenderView />)
    await waitFor(() => expect(calls).toEqual([
      ['on', 'kalender:stand'],
      ['kalender:lage', { lage: 'sichtbar', flaeche: FLAECHE }],
    ]))
    expect(screen.getByRole('heading', { name: 'Kalender' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Kalender wird geladen …')
    unmount()
    expect(calls.at(-1)).toEqual(['kalender:lage', { lage: 'weg' }])
    expect(stand).toBeNull()
  })

  it('zeigt je Zustand genau den vereinbarten Satz', () => {
    expect(KALENDER_TEXT).toEqual({
      laedt: 'Kalender wird geladen …',
      da: null,
      'andere-marke': 'Für diese Marke gibt es keinen Sales-Kalender',
      'kein-zugang': 'Kein Zugang zu Sales',
      anmelden: 'Bitte in Sales anmelden',
      'nicht-erreichbar': 'Sales ist nicht erreichbar',
      veraltet: 'Dieses Sales kann den Kalender hier noch nicht zeigen',
    })
    render(<KalenderView />)
    for (const [wort, satz] of Object.entries(KALENDER_TEXT)) {
      melde(wort)
      if (satz === null) expect(screen.queryByRole('status')).toBeNull()
      else expect(screen.getByRole('status').textContent).toContain(satz)
      expect(screen.getByRole('button', { name: 'In Sales öffnen' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Erneut versuchen' }) !== null)
        .toBe(wort === 'nicht-erreichbar' || wort === 'veraltet')
    }
  })

  it('beide Knöpfe melden der App ihre Aktion', () => {
    render(<KalenderView />)
    melde('nicht-erreichbar')
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    fireEvent.click(screen.getByRole('button', { name: 'In Sales öffnen' }))
    expect(calls.filter(([c]) => c === 'kalender:aktion')).toEqual([
      ['kalender:aktion', { aktion: 'erneut' }],
      ['kalender:aktion', { aktion: 'in-sales' }],
    ])
  })

  it('ohne antwortende App steht ein Satz da statt eines ewigen Ladehinweises', async () => {
    antwort = async () => ({ ok: false })
    const { unmount } = render(<KalenderView />)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Sales ist nicht erreichbar'))
    unmount()
    antwort = async () => { throw new Error('kanal_nicht_freigegeben') }
    render(<KalenderView />)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Sales ist nicht erreichbar'))
  })

  it('ein Dialog über der Fläche verdeckt sie, danach ist sie wieder sichtbar', async () => {
    render(<KalenderView />)
    await waitFor(() => expect(calls).toHaveLength(2))
    const dialog = document.createElement('div')
    dialog.dataset.slot = 'dialog-content'
    dialog.dataset.state = 'open'
    dialog.getBoundingClientRect = () => new DOMRect(400, 200, 300, 200)
    document.body.append(dialog)
    await waitFor(() => expect(calls.at(-1)).toEqual(['kalender:lage', { lage: 'verdeckt' }]))
    dialog.remove()
    await waitFor(() => expect(calls.at(-1)).toEqual(['kalender:lage', { lage: 'sichtbar', flaeche: FLAECHE }]))
  })

  it('lehnt die App den Kanal ab, bleibt ein Klick auf beide Knöpfe ohne unbehandelten Fehler', async () => {
    antwort = async () => { throw new Error('kanal_nicht_freigegeben') }
    render(<KalenderView />)
    // Vitest lässt den Lauf bei einer unbehandelten Ablehnung scheitern.
    fireEvent.click(await screen.findByRole('button', { name: 'Erneut versuchen' }))
    fireEvent.click(screen.getByRole('button', { name: 'In Sales öffnen' }))
    await act(() => new Promise<void>((fertig) => setTimeout(fertig, 0)))
    expect(calls.filter(([c]) => c === 'kalender:aktion')).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toContain('Sales ist nicht erreichbar')
  })
})

describe('Wechsel zwischen gezeichnetem Konzept und Kalender', () => {
  const PFAD = 'knowledge/Konzepte/A.html'
  // Wie in der Mitte der App: ein Zeichnen nimmt die eine Ansicht heraus und setzt die andere ein.
  const Mitte = ({ vorn }: { vorn: 'konzept' | 'kalender' }) =>
    vorn === 'konzept' ? <KonzeptLesefassung html="<h1>Quitte</h1>" path={PFAD} /> : <KalenderView />
  const gemeldet = () => calls.filter(([c]) => c !== 'on').map(([c, a]) => [c, (a as { lage?: string }).lage])
  // Auch eine späte Meldung der alten Ansicht (nächste Bilder) soll hier auffallen.
  const bilderAbwarten = () => act(() => new Promise<void>((fertig) => setTimeout(fertig, 60)))

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      // Aus dem Baum genommen misst ein echter Browser nichts mehr.
      return this.isConnected && ['kalender-flaeche', 'konzept-lesefassung'].includes(this.dataset.testid ?? '')
        ? new DOMRect(272, 120, 900, 600)
        : new DOMRect()
    })
  })

  it('Konzept → Kalender: erst „weg" für das Konzept, dann liegt der Kalender da', async () => {
    const { rerender } = render(<Mitte vorn="konzept" />)
    await waitFor(() => expect(gemeldet().at(-1)).toEqual(['konzept:gezeichnetLage', 'sichtbar']))
    calls = []
    rerender(<Mitte vorn="kalender" />)
    await bilderAbwarten()
    expect(gemeldet()).toEqual([
      ['konzept:gezeichnetLage', 'weg'],
      ['kalender:lage', 'sichtbar'],
    ])
  })

  it('Kalender → Konzept: erst „weg" für den Kalender, dann wird das Konzept gezeichnet', async () => {
    const { rerender } = render(<Mitte vorn="kalender" />)
    await waitFor(() => expect(gemeldet().at(-1)).toEqual(['kalender:lage', 'sichtbar']))
    calls = []
    rerender(<Mitte vorn="konzept" />)
    await bilderAbwarten()
    expect(gemeldet()).toEqual([
      ['kalender:lage', 'weg'],
      ['konzept:gezeichnetZeigen', undefined],
      ['konzept:gezeichnetLage', 'sichtbar'],
    ])
  })
})
