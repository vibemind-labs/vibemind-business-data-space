import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seitText } from '@/lib/freigaben'
import { FreigabenAbschnitt } from './freigaben-abschnitt'

const JETZT = new Date(2026, 11, 28, 12, 0, 0)
const vor = (minuten: number) => new Date(JETZT.getTime() - minuten * 60_000).toISOString()
const eintrag = (kennung: string, mehr: Record<string, unknown> = {}) =>
  ({ kennung, art: 'WhatsApp', titel: `Probe ${kennung}`, seit: vor(5), gescheitert: false, ...mehr })
const liste = (eintraege: unknown[], mehr: Record<string, unknown> = {}) =>
  ({ stand: 'da', eintraege, gesamt: eintraege.length, unvollstaendig: false, ...mehr })

let anfragen: Array<[string, unknown]> = []
let antwort: () => Promise<unknown> = async () => liste([])
const onOeffnen = vi.fn()
const ruhe = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const zeige = async (a: unknown) => {
  antwort = async () => a
  const r = render(<FreigabenAbschnitt onOeffnen={onOeffnen} />)
  await ruhe()
  return r
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(JETZT)
  anfragen = []
  onOeffnen.mockReset()
  Object.assign(window, {
    ipc: { invoke: (c: string, a: unknown) => { anfragen.push([c, a]); return antwort() }, on: () => () => {}, send: () => {} },
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete (window as unknown as { ipc?: unknown }).ipc
})

describe('seitText', () => {
  it('nennt Minuten, Stunden, gestern und Tage', () => {
    const faelle: Array<[number, string]> = [
      [0, 'gerade eben'], [1, 'seit 1 Min.'], [5, 'seit 5 Min.'], [59, 'seit 59 Min.'], [60, 'seit 1 Std.'],
      [120, 'seit 2 Std.'], [23 * 60 + 59, 'seit 23 Std.'], [24 * 60, 'seit gestern'], [35 * 60, 'seit gestern'],
      [37 * 60, 'seit 2 Tagen'], [3 * 24 * 60, 'seit 3 Tagen'],
    ]
    for (const [minuten, text] of faelle) expect(seitText(vor(minuten), JETZT.getTime())).toBe(text)
  })
  it('ohne Zeit, bei unlesbarer Zeit und bei einer Zeit in der Zukunft keine Dauer', () => {
    expect(seitText(null, JETZT.getTime())).toBe('')
    expect(seitText('irgendwann', JETZT.getTime())).toBe('')
    expect(seitText(vor(-30), JETZT.getTime())).toBe('gerade eben')
  })
})

describe('FreigabenAbschnitt', () => {
  it('zeigt je Eintrag eine Zeile als Knopf, die ihre Kennung öffnet', async () => {
    await zeige(liste([
      eintrag('entwurf-a', { seit: vor(120) }),
      eintrag('pult-b', { art: 'Newsletter', titel: 'Winter', seit: vor(24 * 60) }),
      eintrag('entwurf-c', { art: 'E-Mail', titel: 'Muster', gescheitert: true }),
      eintrag('mails', { art: 'Mails', titel: 'Aufräumen', seit: null }),
    ]))
    expect(screen.getByText('Wartet auf deine Freigabe (4)')).toBeTruthy()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'WhatsApp · Probe entwurf-aseit 2 Std.', 'Newsletter · Winterseit gestern', 'E-Mail · Mustergescheitert', 'Mails · Aufräumen',
    ])
    fireEvent.click(screen.getByRole('button', { name: /Newsletter · Winter/ }))
    expect(onOeffnen.mock.calls).toEqual([['pult-b']])
    expect(anfragen).toEqual([['freigaben:liste', null]])
  })

  it('nennt, wie viele weitere in Sales warten', async () => {
    await zeige(liste([eintrag('a'), eintrag('b')], { gesamt: 9 }))
    expect(screen.getByText('Wartet auf deine Freigabe (9)')).toBeTruthy()
    expect(screen.getByText('und noch 7 weitere in Sales')).toBeTruthy()
  })

  it('sagt, wenn die Liste unvollständig ist, auch wenn sie leer ist', async () => {
    const { unmount } = await zeige(liste([eintrag('a')], { unvollstaendig: true }))
    expect(screen.getByRole('status').textContent).toBe('Die Liste ist gerade nicht vollständig.')
    expect(screen.queryByText(/weitere in Sales/)).toBeNull()
    unmount()
    await zeige(liste([], { unvollstaendig: true }))
    expect(screen.getByText('Wartet auf deine Freigabe')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Die Liste ist gerade nicht vollständig.')
  })

  it('leer und vollständig, andere Marke, kein Zugang: gar nichts', async () => {
    for (const a of [liste([]), liste([], { stand: 'andere-marke' }), liste([], { stand: 'kein-zugang' })]) {
      const { container, unmount } = await zeige(a)
      expect(container.innerHTML).toBe('')
      unmount()
    }
  })

  it('je Hindernis ein Satz, „Erneut versuchen" nur, wo es hilft, und das holt neu', async () => {
    const saetze = {
      anmelden: 'Bitte in Sales anmelden',
      'nicht-erreichbar': 'Sales ist nicht erreichbar',
      veraltet: 'Dieses Sales kann Freigaben hier noch nicht zeigen',
    }
    for (const [stand, satz] of Object.entries(saetze)) {
      const { unmount } = await zeige(liste([], { stand }))
      expect(screen.getByRole('status').textContent).toBe(satz)
      expect(screen.queryByRole('button', { name: 'Erneut versuchen' }) !== null).toBe(stand !== 'anmelden')
      unmount()
    }
    await zeige(liste([], { stand: 'nicht-erreichbar' }))
    antwort = async () => liste([eintrag('a')])
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    // Der Klick wirkt sofort, der Abschnitt verschwindet nicht erst.
    expect(screen.getByRole('status').textContent).toBe('Freigaben werden geladen …')
    await ruhe()
    expect(screen.getByText('Wartet auf deine Freigabe (1)')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('dauert die erste Antwort, steht das da, statt leer auszusehen', async () => {
    antwort = () => new Promise(() => {})
    const { container } = render(<FreigabenAbschnitt onOeffnen={onOeffnen} />)
    await ruhe(900)
    expect(container.innerHTML).toBe('')
    await ruhe(200)
    expect(screen.getByRole('status').textContent).toBe('Freigaben werden geladen …')
  })

  it('nimmt die Zeilen von der automatischen Klick-Erfassung aus', async () => {
    // posthog-js erfasst Klicks samt Knopftext, außer unter dieser Klasse; hier stehen Namen aus Sales.
    await zeige(liste([eintrag('a')]))
    expect(screen.getByRole('button').closest('.ph-no-capture')).not.toBeNull()
  })
})
