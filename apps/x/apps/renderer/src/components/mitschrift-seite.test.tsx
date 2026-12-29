import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const teile = vi.hoisted(() => ({ schalter: true, fehler: vi.fn() }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get MEETINGS_ENABLED() { return teile.schalter },
}))
vi.mock('@/lib/toast', () => ({ toast: teile.fehler }))
import { MitschriftSeite } from './mitschrift-seite'

const A = '0a1b2c3d-1111-4222-8333-444455556666'
const B = 'ffffffff-1111-4222-8333-444455556666'
const kopf = (kennung: string, erzeuger = 'rowboat-mitschriften') =>
  `---\nerzeugt_von: ${erzeuger}\nschluessel: ${kennung}\ntitel: "Probe"\ndatum: 2026-12-28\nhandbuch: ja\n---`
let lagen: unknown[] = []
let lesen: () => Promise<unknown> = async () => ({ exists: false })

beforeEach(() => {
  teile.schalter = true
  teile.fehler.mockClear()
  lagen = []
  lesen = async () => ({ exists: false })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { lage: string; kennung: string }) => {
        if (kanal === 'meetings:lage') { lagen.push([a.kennung, a.lage]); return { ok: true } }
        if (kanal === 'workspace:exists') return lesen()
        return {}
      },
      on: () => () => {},
      send: () => {},
    },
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const onOeffnen = vi.fn()
const seite = (frontmatter: string | null, historie = false) => (
  <MitschriftSeite frontmatter={frontmatter} historie={historie} onOeffnen={onOeffnen}>
    <textarea aria-label="Notiz" />
  </MitschriftSeite>
)
const notiz = () => screen.getByLabelText('Notiz')
const verborgen = () => notiz().closest('.hidden') !== null
const offen = () => screen.queryByTestId('mitschrift-flaeche') !== null

describe('MitschriftSeite', () => {
  it('lässt jede andere Notiz, wie sie ist', () => {
    for (const fm of [null, kopf(A, 'selbstbild'), kopf(A, 'rowboat-geschaeftsdaten')]) {
      render(seite(fm))
      expect(screen.queryByRole('status')).toBeNull()
      expect(screen.queryAllByRole('button')).toEqual([])
      expect(verborgen()).toBe(false)
      cleanup()
    }
  })

  it('das Blatt nimmt den Platz der Notiz ein; zurück steht sie unverändert da', () => {
    render(seite(kopf(A)))
    const vorher = notiz()
    fireEvent.click(screen.getByRole('button', { name: 'Bericht öffnen' }))
    expect(offen()).toBe(true)
    expect(verborgen()).toBe(true)
    expect(screen.queryByRole('button', { name: 'Anmerkung schreiben' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '‹ Mitschrift' }))
    expect(offen()).toBe(false)
    expect(verborgen()).toBe(false)
    expect(notiz()).toBe(vorher)
  })

  it('steht unter demselben Pfad auf einmal eine andere Mitschrift, ist das Blatt zu und bleibt es', () => {
    const { rerender } = render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Handbuch öffnen' }))
    lagen = []
    rerender(seite(kopf(B)))
    expect(offen()).toBe(false)
    expect(lagen).toEqual([[A, 'weg']])
    rerender(seite(kopf(A)))
    expect(offen()).toBe(false)
  })

  it('eine Neu-Auswertung derselben Mitschrift lässt das Blatt offen', () => {
    const { rerender } = render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Bericht öffnen' }))
    lagen = []
    rerender(seite(kopf(A).replace('Probe', 'Neuer Titel')))
    expect(offen()).toBe(true)
    expect(lagen).toEqual([])
  })

  it('beim Blick auf eine frühere Fassung ist das Blatt zu und die Zeile weg', () => {
    const { rerender } = render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Bericht öffnen' }))
    rerender(seite(kopf(A), true))
    expect(offen()).toBe(false)
    expect(verborgen()).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('„Anmerkung schreiben“ öffnet die eigene Notiz', async () => {
    render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Anmerkung schreiben' }))
    await waitFor(() => expect(onOeffnen).toHaveBeenCalledWith('knowledge/Mitschriften/Anmerkungen/2026-12-28 Probe (0a1b2c3d).md'))
  })

  it('geht das nicht, sagt es das und springt nirgendwohin', async () => {
    onOeffnen.mockClear()
    lesen = async () => { throw new Error('gesperrt') }
    render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Anmerkung schreiben' }))
    await waitFor(() => expect(teile.fehler).toHaveBeenCalledWith('Die Anmerkung ließ sich nicht öffnen.', 'error'))
    expect(onOeffnen).not.toHaveBeenCalled()
  })

  it('wer inzwischen woanders ist, wird nicht zurückgeholt', async () => {
    onOeffnen.mockClear()
    let weiter: (r: unknown) => void = () => {}
    lesen = () => new Promise((r) => { weiter = r })
    const { unmount } = render(seite(kopf(A)))
    fireEvent.click(screen.getByRole('button', { name: 'Anmerkung schreiben' }))
    unmount()
    await act(async () => { weiter({ exists: false }); await new Promise((r) => setTimeout(r, 10)) })
    expect(onOeffnen).not.toHaveBeenCalled()
  })
})
