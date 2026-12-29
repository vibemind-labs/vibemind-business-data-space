import { act, cleanup, renderHook } from '@testing-library/react'
import type { flags } from '@x/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSalesListe, type SalesListe } from './use-sales-liste'

// Takt, Rückkehr, Verwerfen und Verlassen prüft use-freigaben.test.tsx über denselben Baustein.
const antwort = (eintraege: string[]): SalesListe<string> => ({ stand: 'da', eintraege, gesamt: eintraege.length, unvollstaendig: false })
const anschluss = (name: string) => {
  const hoerer = new Set<(stand: flags.KalenderStand) => void>()
  return {
    hoerer,
    holen: vi.fn(async () => antwort([name])),
    standHoeren: (melde: (stand: flags.KalenderStand) => void) => { hoerer.add(melde); return () => { hoerer.delete(melde) } },
  }
}
const ruhe = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('zwei Listen nebeneinander holen und verwerfen jede für sich', async () => {
  const a = anschluss('a')
  const b = anschluss('b')
  const { result } = renderHook(() => ({ a: useSalesListe(a), b: useSalesListe(b) }))
  await ruhe()
  expect(result.current.a.liste).toMatchObject(antwort(['a']))
  expect(result.current.b.liste).toMatchObject(antwort(['b']))
  act(() => a.hoerer.forEach((melde) => melde('laedt')))
  expect(result.current.a.liste).toMatchObject({ stand: 'laedt', eintraege: [], gesamt: 0 })
  expect(result.current.b.liste).toMatchObject(antwort(['b']))
  await ruhe()
  expect(a.holen).toHaveBeenCalledTimes(2)
  expect(b.holen).toHaveBeenCalledTimes(1)
})

it('scheitert das Holen, ist die Liste nicht erreichbar statt leer', async () => {
  const a = anschluss('a')
  a.holen.mockRejectedValueOnce(new Error('kanal_nicht_freigegeben'))
  const { result } = renderHook(() => useSalesListe(a))
  await ruhe()
  expect(result.current.liste).toMatchObject({ stand: 'nicht-erreichbar', eintraege: [] })
  act(() => result.current.erneut())
  expect(result.current.liste).toMatchObject({ stand: 'laedt' })
  await ruhe()
  expect(result.current.liste).toMatchObject(antwort(['a']))
})
