import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useFreigaben } from './use-freigaben'

const LISTE = {
  stand: 'da',
  eintraege: [{ kennung: 'entwurf-a', art: 'WhatsApp', titel: 'Probe', seit: null, gescheitert: false }],
  gesamt: 1,
  unvollstaendig: false,
}
type Offen = { loese: (a: unknown) => void; scheitere: () => void }
let offen: Offen[] = []
let hoerer: ((e: { stand: string }) => void) | null = null
let sichtbarkeit: DocumentVisibilityState = 'visible'
const ruhe = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const antworte = async (a: unknown = LISTE) => { offen.at(-1)?.loese(a); await ruhe() }

beforeEach(() => {
  vi.useFakeTimers()
  offen = []
  hoerer = null
  sichtbarkeit = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => sichtbarkeit)
  Object.assign(window, {
    ipc: {
      invoke: () => new Promise((loese, nein) => { offen.push({ loese, scheitere: () => nein(new Error('kanal_nicht_freigegeben')) }) }),
      on: (kanal: string, fn: (e: { stand: string }) => void) => {
        if (kanal === 'freigaben:stand') hoerer = fn
        return () => { hoerer = null }
      },
      send: () => {},
    },
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete (window as unknown as { ipc?: unknown }).ipc
})

it('holt beim Öffnen, bei Fokus des Fensters und alle 60 s', async () => {
  const { result } = renderHook(() => useFreigaben())
  expect(result.current.liste).toBeNull()
  expect(offen).toHaveLength(1)
  await antworte()
  expect(result.current.liste).toMatchObject(LISTE)
  act(() => { window.dispatchEvent(new Event('focus')) })
  expect(offen).toHaveLength(2)
  await antworte()
  await ruhe(59_000)
  expect(offen).toHaveLength(2)
  await ruhe(1_000)
  expect(offen).toHaveLength(3)
})

it('stellt nie zwei Anfragen zugleich', async () => {
  renderHook(() => useFreigaben())
  act(() => { window.dispatchEvent(new Event('focus')) })
  await ruhe(180_000)
  expect(offen).toHaveLength(1)
  await antworte()
  await ruhe(60_000)
  expect(offen).toHaveLength(2)
})

it('ruht, solange die Seite verborgen ist, und holt, sobald sie wieder zu sehen ist', async () => {
  renderHook(() => useFreigaben())
  await antworte()
  sichtbarkeit = 'hidden'
  await ruhe(180_000)
  expect(offen).toHaveLength(1)
  sichtbarkeit = 'visible'
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  expect(offen).toHaveLength(2)
})

it('scheitert eine spätere Anfrage, ist die alte Liste weg', async () => {
  const { result } = renderHook(() => useFreigaben())
  await antworte()
  await ruhe(60_000)
  offen.at(-1)?.scheitere()
  await ruhe()
  expect(result.current.liste).toMatchObject({ stand: 'nicht-erreichbar', eintraege: [], gesamt: 0 })
  await ruhe(60_000)
  await antworte()
  expect(result.current.liste).toMatchObject(LISTE)
})

it('„erneut" zeigt keinen alten Stand und wartet eine laufende Anfrage ab, statt eine zweite zu stellen', async () => {
  const { result } = renderHook(() => useFreigaben())
  await antworte({ ...LISTE, stand: 'nicht-erreichbar', eintraege: [], gesamt: 0 })
  await ruhe(60_000)
  expect(offen).toHaveLength(2)
  act(() => result.current.erneut())
  expect(result.current.liste).toMatchObject({ stand: 'laedt', eintraege: [] })
  expect(offen).toHaveLength(2)
  // Die Antwort auf die Anfrage von vor dem Klick zählt nicht mehr.
  await antworte({ ...LISTE, stand: 'nicht-erreichbar', eintraege: [], gesamt: 0 })
  expect(result.current.liste).toMatchObject({ stand: 'laedt', eintraege: [] })
  expect(offen).toHaveLength(3)
  await antworte()
  expect(result.current.liste).toMatchObject(LISTE)
})

it('Marke oder Zugang geändert: die Liste ist sofort weg und wird neu geholt', async () => {
  const { result } = renderHook(() => useFreigaben())
  await antworte()
  act(() => hoerer?.({ stand: 'laedt' }))
  expect(result.current.liste).toMatchObject({ stand: 'laedt', eintraege: [], gesamt: 0 })
  expect(offen).toHaveLength(2)
  await antworte({ ...LISTE, gesamt: 5 })
  expect(result.current.liste).toMatchObject({ stand: 'da', gesamt: 5 })
  // Andere Wörter gelten dem Blatt, nicht der Liste.
  act(() => hoerer?.({ stand: 'da' }))
  expect(offen).toHaveLength(2)
})

it('eine Antwort auf eine Anfrage von vor der Meldung wird nie gezeigt, auch nicht für ein Bild', async () => {
  const gezeigt: unknown[] = []
  renderHook(() => {
    const { liste } = useFreigaben()
    gezeigt.push(liste?.gesamt ?? null)
  })
  // Meldung und alte Antwort treffen zusammen ein, noch bevor React neu zeichnet.
  await act(async () => {
    hoerer?.({ stand: 'laedt' })
    offen[0].loese({ ...LISTE, gesamt: 77 })
    await vi.advanceTimersByTimeAsync(0)
  })
  expect(gezeigt).not.toContain(77)
  expect(offen).toHaveLength(2)
  await antworte({ ...LISTE, gesamt: 3 })
  expect(gezeigt.at(-1)).toBe(3)
  expect(gezeigt).not.toContain(77)
})

it('mehrere Meldungen kurz nacheinander ergeben genau eine gültige Liste', async () => {
  const { result } = renderHook(() => useFreigaben())
  act(() => { hoerer?.({ stand: 'laedt' }); hoerer?.({ stand: 'laedt' }) })
  expect(offen).toHaveLength(1)
  await antworte({ ...LISTE, gesamt: 1 })
  expect(offen).toHaveLength(2)
  act(() => hoerer?.({ stand: 'laedt' }))
  await antworte({ ...LISTE, gesamt: 2 })
  expect(result.current.liste).toMatchObject({ stand: 'laedt' })
  expect(offen).toHaveLength(3)
  await antworte({ ...LISTE, gesamt: 3 })
  expect(result.current.liste).toMatchObject({ stand: 'da', gesamt: 3 })
  await ruhe(1_000)
  expect(offen).toHaveLength(3)
})

it('nach dem Verlassen fragt nichts mehr', async () => {
  const { unmount } = renderHook(() => useFreigaben())
  await antworte()
  unmount()
  expect(hoerer).toBeNull()
  act(() => { window.dispatchEvent(new Event('focus')) })
  await ruhe(180_000)
  expect(offen).toHaveLength(1)
})
