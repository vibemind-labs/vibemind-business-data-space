import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkVideoKonzept, STEUERUNG_ANZEIGE, STEUERUNG_WERTE, steuerungPaare } from './konzept.js'

/**
 * Gemeinsame Prüffälle für das Feld `steuerung` im Videokonzept. Maßgeblich ist die Datei in vibemind-os
 * (`spaces/rowboat/tests/steuerung_vektoren.json`), hier liegt eine Byte-Kopie. Aufbau: siehe `_hinweis` der Datei.
 */
type Fall = { name: string; setze?: Record<string, unknown>; steuerung?: unknown; fehler: string[] }
type Datei = { _hinweis: string; basis: Record<string, unknown>; faelle: Fall[] }

const DATEI = fileURLToPath(new URL('./__fixtures__/steuerung_vektoren.json', import.meta.url))
const { basis, faelle } = JSON.parse(readFileSync(DATEI, 'utf8')) as Datei

describe('steuerung_vektoren.json', () => {
  it('hat alle Fälle mit eindeutigen Namen, die Basis ist gültig und ohne steuerung', () => {
    expect(faelle).toHaveLength(45)
    expect(new Set(faelle.map((f) => f.name)).size).toBe(faelle.length)
    expect('steuerung' in basis).toBe(false)
    expect(checkVideoKonzept(basis)).toEqual([])
  })

  for (const f of faelle) {
    it(f.name, () => {
      const video: Record<string, unknown> = { ...basis, ...(f.setze ?? {}) }
      if ('steuerung' in f) video.steuerung = f.steuerung
      expect(checkVideoKonzept(video)).toEqual(f.fehler)
    })
  }
})

describe('Werte und Anzeige der Steuerung', () => {
  it('acht Felder mit festen Werten in fester Reihenfolge', () => {
    expect(Object.entries(STEUERUNG_WERTE)).toEqual([
      ['vorwissen', ['laie', 'praktiker', 'fachperson']],
      ['ziel', ['neugier', 'entscheiden', 'lernen', 'handeln']],
      ['ton', ['locker', 'freundlich_sachlich', 'nuechtern']],
      ['anrede', ['du', 'sie']],
      ['humor', ['keiner', 'leicht', 'deutlich']],
      ['spannung', ['ruhig', 'mittel', 'aufregend']],
      ['erzaehlform', ['erklaerung', 'fallgeschichte', 'frage_antwort', 'schritt_fuer_schritt']],
      ['belege', ['unterlagen', 'quelle_nennen']],
    ])
  })

  it('jeder Wert hat einen lesbaren Namen, in derselben Reihenfolge', () => {
    expect(Object.entries(STEUERUNG_ANZEIGE).map(([k, a]) => [k, Object.keys(a.werte)])).toEqual(Object.entries(STEUERUNG_WERTE))
    for (const a of Object.values(STEUERUNG_ANZEIGE)) {
      for (const text of [a.name, ...Object.values(a.werte)]) expect(text).not.toMatch(/_|^$/)
    }
  })

  it('steuerungPaare: acht Paare, Unbekanntes wörtlich, Fehlendes als „fehlt“, ohne Objekt nichts', () => {
    const paare = steuerungPaare({ vorwissen: 'laie', ziel: 'lernen', ton: 'nuechtern', anrede: 'sie', humor: 'constructor', spannung: 7, erzaehlform: 'frage_antwort', fremd: 'x' })
    expect(paare).toEqual([
      ['Vorwissen', 'Laie'], ['Ziel', 'Lernen'], ['Ton', 'nüchtern'], ['Anrede', 'Sie'],
      ['Humor', 'constructor'], ['Spannung', 'fehlt'], ['Erzählform', 'Frage und Antwort'], ['Belege', 'fehlt'],
    ])
    for (const roh of [undefined, null, 'laie', 3, ['laie']]) expect(steuerungPaare(roh)).toEqual([])
  })
})
