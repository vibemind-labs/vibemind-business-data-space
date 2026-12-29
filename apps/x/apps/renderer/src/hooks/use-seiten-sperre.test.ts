import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSeitenSperre } from './use-seiten-sperre'

const ERZEUGT = '---\nerzeugt_von: selbstbild\n---'
const koepfe: Record<string, string | null> = {
  'knowledge/Doku/A.md': ERZEUGT,
  'knowledge/Doku/B.md': ERZEUGT,
  'knowledge/Notiz.md': null,
  'knowledge/Mitschriften/Kurse/M.md': '---\nerzeugt_von: rowboat-mitschriften\n---',
  'knowledge/companys/X.md': '---\nerzeugt_von: rowboat-geschaeftsdaten\n---',
}
const kopfVon = (pfad: string) => koepfe[pfad] ?? null

describe('useSeitenSperre', () => {
  it('sperrt erzeugte Seiten und lässt Seiten von Hand frei', () => {
    const { result } = renderHook(() => useSeitenSperre(kopfVon))
    expect(result.current.nurAnzeige('knowledge/Doku/A.md')).toBe(true)
    expect(result.current.nurAnzeige('knowledge/Notiz.md')).toBe(false)
    expect(result.current.nurAnzeige('knowledge/companys/X.md')).toBe(false)
    expect(result.current.istFreigegeben('knowledge/Doku/A.md')).toBe(false)
  })

  it('gibt genau die eine Seite frei, die der Mensch freigibt', () => {
    const { result } = renderHook(() => useSeitenSperre(kopfVon))
    act(() => result.current.freigeben('knowledge/Doku/A.md'))
    expect(result.current.nurAnzeige('knowledge/Doku/A.md')).toBe(false)
    expect(result.current.istFreigegeben('knowledge/Doku/A.md')).toBe(true)
    expect(result.current.nurAnzeige('knowledge/Doku/B.md')).toBe(true)
  })

  it('eine Mitschrift lässt sich nicht freigeben', () => {
    const { result } = renderHook(() => useSeitenSperre(kopfVon))
    const pfad = 'knowledge/Mitschriften/Kurse/M.md'
    expect(result.current.immerGesperrt(pfad)).toBe(true)
    act(() => result.current.freigeben(pfad))
    expect(result.current.istFreigegeben(pfad)).toBe(false)
    expect(result.current.nurAnzeige(pfad)).toBe(true)
    expect(result.current.immerGesperrt('knowledge/Doku/A.md')).toBe(false)
    expect(result.current.immerGesperrt('knowledge/Notiz.md')).toBe(false)
  })

  it('sperrt den Ordner der Mitschriften schon, bevor ein Kopf gelesen ist, nicht aber die Anmerkungen', () => {
    const gelesen = new Map<string, string | null>()
    const { result } = renderHook(() => useSeitenSperre((pfad) => gelesen.get(pfad)))
    for (const pfad of ['knowledge/Mitschriften/Kurse/M.md', 'knowledge/Mitschriften/M.md', 'knowledge/mitschriften/Kurse/M.md']) {
      expect(result.current.nurAnzeige(pfad)).toBe(true)
      expect(result.current.immerGesperrt(pfad)).toBe(true)
    }
    for (const pfad of ['knowledge/Mitschriften/Anmerkungen/M.md', 'knowledge/Mitschriften-alt/M.md', 'knowledge/Notes/M.md']) {
      expect(result.current.nurAnzeige(pfad)).toBe(false)
    }
    // Eine eigene Notiz in dem Ordner: der Lauf fasst sie nie an, also bleibt sie änderbar.
    gelesen.set('knowledge/Mitschriften/Kurse/M.md', null)
    expect(result.current.nurAnzeige('knowledge/Mitschriften/Kurse/M.md')).toBe(false)
  })

  it('gilt sofort, auch für eine Funktion, die vor der Freigabe gemerkt wurde', () => {
    const { result } = renderHook(() => useSeitenSperre(kopfVon))
    const vorher = result.current.nurAnzeige
    act(() => result.current.freigeben('knowledge/Doku/A.md'))
    expect(vorher('knowledge/Doku/A.md')).toBe(false)
    expect(result.current.nurAnzeige).toBe(vorher)
  })

  it('liest den Kopf bei jeder Frage neu', () => {
    const lokal: Record<string, string | null> = { 'knowledge/x.md': null }
    const { result } = renderHook(() => useSeitenSperre((p) => lokal[p] ?? null))
    expect(result.current.nurAnzeige('knowledge/x.md')).toBe(false)
    lokal['knowledge/x.md'] = ERZEUGT
    expect(result.current.nurAnzeige('knowledge/x.md')).toBe(true)
  })
})
