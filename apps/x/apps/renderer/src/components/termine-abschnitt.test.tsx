import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => ({ kalender: true }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get KALENDER_ENABLED() { return schalter.kalender },
}))
import { TermineAbschnitt } from './termine-abschnitt'

const A = '0a1b2c3d-1111-5222-8333-444455556666'
const B = 'ffffffff-1111-5222-8333-444455556666'
/** Dienstag, 29.12.2026, 12:00 Ortszeit. */
const JETZT = new Date(2026, 11, 29, 12)
const termin = (kennung: string, beginn: Date, mehr: Record<string, unknown> = {}) => ({
  kennung, titel: 'Probe', beginn: beginn.toISOString(), ende: new Date(beginn.getTime() + 3_600_000).toISOString(), stand: 'kommt', ...mehr,
})
const liste = (eintraege: unknown[], mehr: Record<string, unknown> = {}) =>
  ({ stand: 'da', eintraege, gesamt: eintraege.length, unvollstaendig: false, ...mehr })

let anfragen: Array<[string, unknown]> = []
let hoerer = new Map<string, (e: { stand: string }) => void>()
let antwort: () => Promise<unknown> = async () => liste([])
const onOeffnen = vi.fn()
const onOpenKalender = vi.fn()
const ruhe = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const zeige = async (a: unknown) => {
  antwort = async () => a
  const r = render(<TermineAbschnitt onOeffnen={onOeffnen} onOpenKalender={onOpenKalender} />)
  await ruhe()
  return r
}
const zeilen = () => screen.getAllByRole('button').map((b) => [...b.querySelectorAll('span')].map((s) => s.textContent).filter(Boolean))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(JETZT)
  schalter.kalender = true
  anfragen = []
  hoerer = new Map()
  onOeffnen.mockReset()
  onOpenKalender.mockReset()
  Object.assign(window, {
    ipc: {
      invoke: (c: string, a: unknown) => { anfragen.push([c, a]); return antwort() },
      on: (c: string, fn: (e: { stand: string }) => void) => { hoerer.set(c, fn); return () => { hoerer.delete(c) } },
      send: () => {},
    },
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete (window as unknown as { ipc?: unknown }).ipc
})

describe('TermineAbschnitt', () => {
  it('zeigt je Tag die Termine mit Uhrzeit, Titel und Stand; eine Zeile öffnet ihre Kennung', async () => {
    await zeige(liste([
      termin(A, new Date(2026, 11, 29, 14, 5), { titel: 'Erster' }),
      termin(B, new Date(2026, 11, 30, 9), { titel: 'Zweiter', stand: 'ohne-bot' }),
      termin('eeeeeeee-1111-5222-8333-444455556666', new Date(2026, 11, 31, 10), { titel: 'Dritter', stand: 'kein-link' }),
    ]))
    expect(screen.getByRole('heading', { name: 'Kommende Termine' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Heute', 'Morgen', 'Do 31.12.'])
    expect(zeilen()).toEqual([['14:05', 'Erster', 'Bot kommt'], ['09:00', 'Zweiter', 'ohne Bot'], ['10:00', 'Dritter', 'kein Meeting-Link']])
    fireEvent.click(screen.getByRole('button', { name: /Zweiter/ }))
    expect(onOeffnen.mock.calls).toEqual([[B]])
    expect(anfragen).toEqual([['meetings:termine', null]])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('ein gestern begonnener Termin, der noch läuft, steht unter „Heute“ ganz oben', async () => {
    await zeige(liste([
      termin(A, new Date(2026, 11, 29, 8), { titel: 'Heute früh' }),
      termin(B, new Date(2026, 11, 28, 23), { titel: 'Seit gestern', stand: 'laeuft' }),
    ]))
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Heute'])
    expect(zeilen().map(([, titel]) => titel)).toEqual(['Seit gestern', 'Heute früh'])
  })

  it('ein laufender Termin bekommt nach Mitternacht „gestern“, noch einen Tag später das Datum vor die Uhrzeit', async () => {
    vi.setSystemTime(new Date(2026, 11, 28, 23, 59, 30))
    await zeige(liste([termin(A, new Date(2026, 11, 28, 23), { stand: 'laeuft' })]))
    const zeit = () => zeilen()[0][0]
    expect(zeit()).toBe('23:00')
    await ruhe(60_000)
    expect(zeit()).toBe('gestern 23:00')
    expect(screen.getByText('gestern 23:00').className).toContain('whitespace-nowrap')
    vi.setSystemTime(new Date(2026, 11, 30, 0, 1))
    await ruhe(60_000)
    expect(zeit()).toBe('28.12. 23:00')
  })

  it('nach Mitternacht rücken die Tage beim nächsten Holen weiter', async () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 30))
    await zeige(liste([termin(A, new Date(2027, 0, 1, 10))]))
    expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('Morgen')
    await ruhe(60_000)
    expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('Heute')
  })

  it.each([
    ['laeuft', 'Aufnahme läuft'], ['pausiert', 'Aufnahme pausiert'], ['wartet', 'Bot wartet auf Einlass'], ['kommt', 'Bot kommt'],
    ['ohne-bot', 'ohne Bot'], ['kein-link', 'kein Meeting-Link'], ['ohne-aufnahme', 'ohne Aufnahme'], ['beendet', 'Aufnahme beendet'],
    ['pruefen', 'bitte nachsehen'],
  ])('Stand „%s“ heißt „%s“; nur die laufende Aufnahme hat den roten Punkt, nur „bitte nachsehen“ ist hervorgehoben', async (stand, text) => {
    await zeige(liste([termin(A, JETZT, { stand })]))
    const schild = screen.getByText(text)
    expect(schild.querySelector('[class*="bg-red"]') !== null).toBe(stand === 'laeuft')
    expect(schild.className.includes('text-amber')).toBe(stand === 'pruefen')
  })

  it('leer: sagt, bis wann keine Termine anstehen, mit dem Weg in den Kalender', async () => {
    await zeige(liste([]))
    expect(screen.getByRole('heading', { name: 'Kommende Termine' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Keine Termine mit Kunden oder Lernenden bis Freitag, 01.01.')
    fireEvent.click(screen.getByRole('button', { name: 'Kalender öffnen' }))
    expect(onOpenKalender).toHaveBeenCalledTimes(1)
  })

  it('leer ohne Kalender: kein Knopf, der nirgends hinführt', async () => {
    schalter.kalender = false
    await zeige(liste([]))
    expect(screen.getByRole('status').textContent).toMatch(/^Keine Termine/)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('unvollständig: sagt es unter der Liste; ohne Einträge behauptet er nicht, es gebe keine Termine', async () => {
    const { unmount } = await zeige(liste([termin(A, JETZT)], { unvollstaendig: true }))
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('Die Liste ist gerade nicht vollständig.')
    unmount()
    await zeige(liste([], { unvollstaendig: true }))
    expect(screen.getByRole('status').textContent).toBe('Die Liste ist gerade nicht vollständig.')
    expect(screen.queryByText(/Keine Termine/)).toBeNull()
  })

  it('zählt Sales mehr Termine, als hier stehen, gilt die Liste ebenfalls als unvollständig', async () => {
    await zeige(liste([], { gesamt: 2 }))
    expect(screen.getByRole('status').textContent).toBe('Die Liste ist gerade nicht vollständig.')
  })

  it.each([
    ['laedt', 'Termine werden geladen …', false],
    ['andere-marke', 'Termine gibt es nur bei der Marke, zu der Sales gehört', false],
    ['kein-zugang', 'Kein Zugang zu Sales', false],
    ['anmelden', 'Bitte in Sales anmelden', false],
    ['nicht-erreichbar', 'Sales ist nicht erreichbar', true],
    ['veraltet', 'Dieses Sales kann Termine hier noch nicht zeigen', true],
  ])('Hindernis „%s“: der Abschnitt bleibt stehen und sagt es', async (stand, satz, nochmal) => {
    await zeige(liste([], { stand }))
    expect(screen.getByRole('heading', { name: 'Kommende Termine' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(satz)
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' }) !== null).toBe(nochmal)
    expect(screen.queryByRole('button', { name: 'Kalender öffnen' })).toBeNull()
  })

  it('„Erneut versuchen“ wirkt sofort und holt neu', async () => {
    await zeige(liste([], { stand: 'nicht-erreichbar' }))
    antwort = async () => liste([termin(A, JETZT)])
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(screen.getByRole('status').textContent).toBe('Termine werden geladen …')
    await ruhe()
    expect(zeilen()).toEqual([['12:00', 'Probe', 'Bot kommt']])
  })

  it('bis zur ersten Antwort steht da, dass geladen wird', () => {
    antwort = () => new Promise(() => {})
    render(<TermineAbschnitt onOeffnen={onOeffnen} />)
    expect(screen.getByRole('status').textContent).toBe('Termine werden geladen …')
  })

  it('meldet die App über „meetings:stand“ einen Wechsel, sind die alten Termine sofort weg', async () => {
    await zeige(liste([termin(A, JETZT)]))
    antwort = async () => liste([], { stand: 'andere-marke' })
    act(() => hoerer.get('meetings:stand')?.({ stand: 'laedt' }))
    expect(screen.queryByText('Probe')).toBeNull()
    await ruhe()
    expect(screen.getByRole('status').textContent).toBe('Termine gibt es nur bei der Marke, zu der Sales gehört')
    expect([...hoerer.keys()]).toEqual(['meetings:stand'])
  })

  it('nimmt den Abschnitt von der automatischen Klick-Erfassung aus', async () => {
    await zeige(liste([termin(A, JETZT)]))
    expect(screen.getByRole('button').closest('.ph-no-capture')).not.toBeNull()
  })
})
