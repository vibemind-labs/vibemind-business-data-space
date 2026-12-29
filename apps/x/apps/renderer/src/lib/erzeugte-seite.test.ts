import { describe, expect, it } from 'vitest'
import { erzeugtVon, gesperrterErzeuger, istMitschrift, istNurAnzeige } from './erzeugte-seite'

const kopf = (...zeilen: string[]) => ['---', ...zeilen, '---'].join('\n')

describe('erzeugtVon', () => {
  it('nennt den Erzeuger aus dem Kopf der Seite', () => {
    expect(erzeugtVon(kopf('erzeugt_von: selbstbild', 'grundlage: "abc"'))).toBe('selbstbild')
  })

  it('nimmt Anführungszeichen um den Wert weg', () => {
    expect(erzeugtVon(kopf('space: "marketing"', 'erzeugt_von: "doku-loop"'))).toBe('doku-loop')
    expect(erzeugtVon(kopf("erzeugt_von: 'doku-loop'"))).toBe('doku-loop')
  })

  it('liest auch einen Kopf mit Windows-Zeilenenden', () => {
    expect(erzeugtVon('---\r\nerzeugt_von: selbstbild\r\n---')).toBe('selbstbild')
  })

  it('ist null bei einer Seite ohne Kopf oder ohne die Zeile', () => {
    expect(erzeugtVon(null)).toBeNull()
    expect(erzeugtVon(kopf('tags: [a, b]'))).toBeNull()
  })

  it('ist null, wenn die Zeile leer ist', () => {
    expect(erzeugtVon(kopf('erzeugt_von:'))).toBeNull()
    expect(erzeugtVon(kopf('erzeugt_von: ""'))).toBeNull()
  })

  it('zählt nur die Zeile ganz links, nicht eine eingerückte unter einem anderen Feld', () => {
    expect(erzeugtVon(kopf('quelle:', '  erzeugt_von: selbstbild'))).toBeNull()
  })

  it('zählt kein Feld, das nur so ähnlich heißt', () => {
    expect(erzeugtVon(kopf('nicht_erzeugt_von: selbstbild', 'erzeugt_von_alt: x'))).toBeNull()
  })
})

describe('gesperrterErzeuger', () => {
  it('nennt die beiden Erzeuger der Doku-Schleife', () => {
    expect(gesperrterErzeuger(kopf('erzeugt_von: selbstbild'))).toBe('selbstbild')
    expect(gesperrterErzeuger(kopf('erzeugt_von: doku-loop'))).toBe('doku-loop')
  })

  it('nennt auch die Mitschriften aus Sales', () => {
    expect(gesperrterErzeuger(kopf('erzeugt_von: rowboat-mitschriften'))).toBe('rowboat-mitschriften')
  })

  it('lässt Seiten anderer Programme in Ruhe, auch wenn sie die Zeile tragen', () => {
    expect(gesperrterErzeuger(kopf('erzeugt_von: rowboat-geschaeftsdaten'))).toBeNull()
    expect(gesperrterErzeuger(kopf('erzeugt_von: rowboat-assistant'))).toBeNull()
    expect(gesperrterErzeuger(null)).toBeNull()
  })
})

describe('istMitschrift', () => {
  it('gilt nur für den Lauf, der die Mitschriften schreibt', () => {
    expect(istMitschrift(kopf('erzeugt_von: rowboat-mitschriften'))).toBe(true)
    for (const fm of [null, kopf('erzeugt_von: selbstbild'), kopf('mitschrift: x')]) expect(istMitschrift(fm)).toBe(false)
  })
})

describe('istNurAnzeige', () => {
  const erzeugt = kopf('erzeugt_von: selbstbild')

  it('sperrt eine erzeugte Seite', () => {
    expect(istNurAnzeige(erzeugt, false)).toBe(true)
  })

  it('sperrt sie nicht mehr, wenn der Mensch sie freigegeben hat', () => {
    expect(istNurAnzeige(erzeugt, true)).toBe(false)
  })

  it('eine Mitschrift bleibt gesperrt, auch wenn sie als freigegeben gilt', () => {
    for (const zeile of ['erzeugt_von: rowboat-mitschriften', 'erzeugt_von: "rowboat-mitschriften"']) {
      expect(istNurAnzeige(kopf(zeile), false)).toBe(true)
      expect(istNurAnzeige(kopf(zeile), true)).toBe(true)
    }
  })

  it('sperrt keine Seite eines anderen Programms', () => {
    expect(istNurAnzeige(kopf('erzeugt_von: rowboat-geschaeftsdaten'), false)).toBe(false)
  })

  it('sperrt nie eine Seite von Hand', () => {
    expect(istNurAnzeige(null, false)).toBe(false)
    expect(istNurAnzeige(kopf('tags: [a]'), false)).toBe(false)
  })
})
