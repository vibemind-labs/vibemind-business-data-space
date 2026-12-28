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
let sichtbarkeit: DocumentVisibilityState = 'visible'
const ruhe = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const antworte = async (a: unknown = LISTE) => { offen.at(-1)?.loese(a); await ruhe() }

beforeEach(() => {
  vi.useFakeTimers()
  offen = []
  sichtbarkeit = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => sichtbarkeit)
  Object.assign(window, {
    ipc: {
      invoke: () => new Promise((loese, nein) => { offen.push({ loese, scheitere: () => nein(new Error('kanal_nicht_freigegeben')) }) }),
      on: () => () => {},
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

it('nach dem Verlassen fragt nichts mehr', async () => {
  const { unmount } = renderHook(() => useFreigaben())
  await antworte()
  unmount()
  act(() => { window.dispatchEvent(new Event('focus')) })
  await ruhe(180_000)
  expect(offen).toHaveLength(1)
})
