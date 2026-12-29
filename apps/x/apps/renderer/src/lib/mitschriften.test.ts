import { beforeEach, describe, expect, it, vi } from 'vitest'
import { anmerkungOeffnen, mitschriftAus } from './mitschriften'

const KENNUNG = '0a1b2c3d-1111-4222-8333-444455556666'
const ORDNER = 'knowledge/Mitschriften/Anmerkungen'
const kopf = (...zeilen: string[]) => ['---', ...zeilen, '---'].join('\n')
const mitschrift = (...mehr: string[]) => kopf(
  'erzeugt_von: rowboat-mitschriften', 'quelle: sales-claw', `schluessel: ${KENNUNG}`, 'art: "Kurse"', ...mehr,
)

describe('mitschriftAus', () => {
  it('liest Kennung, Titel und Tag; das Handbuch nur bei „ja“', () => {
    const zeilen = ['titel: "Kurs, erste Stunde"', 'datum: 2026-12-28', 'uhrzeit: "14:00"']
    const erwartet = { kennung: KENNUNG, titel: 'Kurs, erste Stunde', datum: '2026-12-28' }
    expect(mitschriftAus(mitschrift(...zeilen))).toEqual({ ...erwartet, handbuch: false })
    expect(mitschriftAus(mitschrift(...zeilen, 'handbuch: ja'))).toEqual({ ...erwartet, handbuch: true })
    expect(mitschriftAus(mitschrift(...zeilen, 'handbuch: nein'))?.handbuch).toBe(false)
  })

  it('löst Anführungszeichen und Rückstriche im Titel auf', () => {
    expect(mitschriftAus(mitschrift('titel: "Der \\"neue\\" Plan: Teil 1\\\\2"'))?.titel).toBe('Der "neue" Plan: Teil 1\\2')
    expect(mitschriftAus(mitschrift("titel: 'Wie geht''s weiter'"))?.titel).toBe("Wie geht's weiter")
    expect(mitschriftAus(mitschrift('titel: "„Probe“ 🙂"'))?.titel).toBe('„Probe“ 🙂')
  })

  it('liest auch einen Kopf mit Windows-Zeilenenden', () => {
    expect(mitschriftAus(mitschrift('titel: "Probe"').replace(/\n/g, '\r\n'))?.titel).toBe('Probe')
  })

  it('kennt nur den einen Erzeuger', () => {
    expect(mitschriftAus(null)).toBeNull()
    expect(mitschriftAus(kopf(`schluessel: ${KENNUNG}`))).toBeNull()
    for (const wer of ['selbstbild', 'rowboat-geschaeftsdaten', 'rowboat-mitschriften-2']) {
      expect(mitschriftAus(kopf(`erzeugt_von: ${wer}`, `schluessel: ${KENNUNG}`, 'titel: "x"'))).toBeNull()
    }
  })

  it('verlangt eine gültige Kennung', () => {
    for (const falsch of ['', '0a1b2c3d', KENNUNG.toUpperCase(), `${KENNUNG}x`, '12345678', '[a, b]']) {
      expect(mitschriftAus(kopf('erzeugt_von: rowboat-mitschriften', `schluessel: ${falsch}`, 'titel: "x"'))).toBeNull()
    }
  })

  it('ein unlesbarer Kopf ist keine Mitschrift und kein Absturz', () => {
    expect(mitschriftAus(mitschrift('titel: "offen'))).toBeNull()
  })

  it('kommt ohne Titel und ohne Tag aus', () => {
    expect(mitschriftAus(mitschrift('datum: demnächst'))).toEqual({ kennung: KENNUNG, titel: 'Mitschrift', datum: '', handbuch: false })
  })
})

describe('anmerkungOeffnen', () => {
  let dateien: Map<string, string>
  let geschrieben: string[]
  const invoke = vi.fn(async (kanal: string, a: { path: string; data: string }) => {
    if (kanal === 'workspace:exists') {
      return { exists: dateien.has(a.path) || [...dateien.keys()].some((p) => p.startsWith(`${a.path}/`)) }
    }
    if (kanal === 'workspace:readdir') {
      return [...dateien.keys()].filter((p) => p.startsWith(`${a.path}/`))
        .map((path) => ({ path, name: path.split('/').at(-1), kind: 'file' }))
    }
    if (kanal === 'workspace:writeFile') {
      geschrieben.push(a.path)
      dateien.set(a.path, a.data)
      return {}
    }
    throw new Error(`unerwartet: ${kanal}`)
  })
  beforeEach(() => {
    dateien = new Map()
    geschrieben = []
    invoke.mockClear()
    Object.assign(window, { ipc: { invoke, on: () => () => {}, send: () => {} } })
  })
  const TERMIN = { kennung: KENNUNG, titel: 'Kurs, erste Stunde', datum: '2026-12-28' }

  it('legt beim ersten Mal die Notiz mit Kennung und Überschrift an', async () => {
    const pfad = await anmerkungOeffnen(TERMIN)
    expect(pfad).toBe(`${ORDNER}/2026-12-28 Kurs, erste Stunde (0a1b2c3d).md`)
    expect(dateien.get(pfad)).toBe(`---\nmitschrift: ${KENNUNG}\n---\n\n# Anmerkungen: Kurs, erste Stunde\n\n`)
  })

  it('öffnet eine vorhandene, auch nach neuem Titel und Tag, und schreibt nichts', async () => {
    const alt = await anmerkungOeffnen(TERMIN)
    dateien.set(alt, 'mein Text')
    geschrieben = []
    expect(await anmerkungOeffnen(TERMIN)).toBe(alt)
    expect(await anmerkungOeffnen({ ...TERMIN, titel: 'Ganz anders', datum: '2026-12-29' })).toBe(alt)
    expect(geschrieben).toEqual([])
    expect(dateien.get(alt)).toBe('mein Text')
  })

  it('verwechselt sie nicht mit der Anmerkung zu einer anderen Mitschrift', async () => {
    dateien.set(`${ORDNER}/2026-12-28 Kurs, erste Stunde (ffffffff).md`, 'fremd')
    dateien.set(`${ORDNER}/Liste (0a1b2c3d) alt.md`, 'fremd')
    expect(await anmerkungOeffnen(TERMIN)).toBe(`${ORDNER}/2026-12-28 Kurs, erste Stunde (0a1b2c3d).md`)
  })

  it('zwei schnelle Klicks legen nur eine an', async () => {
    const [a, b] = await Promise.all([anmerkungOeffnen(TERMIN), anmerkungOeffnen(TERMIN)])
    expect(a).toBe(b)
    expect(geschrieben).toEqual([a])
  })

  it.each([
    ['A/B: "C" <D> | E? *F* \\ G', 'A B C D E F G'],
    ['[[Notiz#Teil]] ^x', 'Notiz Teil x'],
    ['Punkt am Ende. . ', 'Punkt am Ende'],
    ['Zeile\neins\u0007', 'Zeile eins'],
    ['???', 'Mitschrift'],
  ])('macht aus %j einen Namen, den Windows annimmt', async (titel, stamm) => {
    expect(await anmerkungOeffnen({ ...TERMIN, titel })).toBe(`${ORDNER}/2026-12-28 ${stamm} (0a1b2c3d).md`)
  })

  it('kürzt einen langen Titel im Namen, ohne ein Zeichen zu zerteilen; die Überschrift behält ihn ganz', async () => {
    const titel = '🙂'.repeat(300)
    const pfad = await anmerkungOeffnen({ ...TERMIN, titel })
    expect(new TextEncoder().encode(pfad.split('/').at(-1)!).length).toBeLessThan(200)
    expect(pfad).toMatch(/^knowledge\/Mitschriften\/Anmerkungen\/2026-12-28 (🙂)+ \(0a1b2c3d\)\.md$/u)
    expect(dateien.get(pfad)).toContain(titel)
  })

  it('ohne Tag beginnt der Name mit dem Titel', async () => {
    expect(await anmerkungOeffnen({ ...TERMIN, datum: '' })).toBe(`${ORDNER}/Kurs, erste Stunde (0a1b2c3d).md`)
  })

  it('kann der Ordner nicht gelesen werden, legt es nichts an', async () => {
    dateien.set(`${ORDNER}/x.md`, '')
    invoke.mockImplementationOnce(async () => ({ exists: true })).mockImplementationOnce(async () => { throw new Error('gesperrt') })
    await expect(anmerkungOeffnen(TERMIN)).rejects.toThrow('gesperrt')
    expect(geschrieben).toEqual([])
    // Der Fehlversuch bleibt nicht hängen.
    expect(await anmerkungOeffnen(TERMIN)).toContain('(0a1b2c3d).md')
  })
})
