import { flags, type ipc } from '@x/shared'
import { describe, expect, it, vi } from 'vitest'
import { TERMIN_STAND_TEXT, beginnText, letzterTagText, meetingsRufZaehlen, nachTagen } from './termine'

// Feste Zone, sonst bewiese der Test zur Zeitumstellung auf einem Rechner ohne Umstellung nichts.
vi.stubEnv('TZ', 'Europe/Berlin')

/** Ortszeit, hier also Berlin. */
const zeit = (j: number, m: number, t: number, h = 0, min = 0) => new Date(j, m - 1, t, h, min)
const termin = (titel: string, beginn: Date): ipc.TerminEintrag => ({
  kennung: '0a1b2c3d-1111-5222-8333-444455556666',
  titel,
  beginn: beginn.toISOString(),
  ende: new Date(beginn.getTime() + 3_600_000).toISOString(),
  stand: 'kommt',
})
const tage = (eintraege: ipc.TerminEintrag[], jetzt: Date) =>
  nachTagen(eintraege, jetzt.getTime()).map(({ tag, eintraege: e }) => [tag, ...e.map((x) => x.titel)])

describe('nachTagen', () => {
  it('nennt heute und morgen beim Namen, danach Wochentag und Datum', () => {
    expect(tage([
      termin('A', zeit(2026, 12, 29, 9)), termin('B', zeit(2026, 12, 29, 15, 30)),
      termin('C', zeit(2026, 12, 30, 0)), termin('D', zeit(2026, 12, 31, 23, 59)),
    ], zeit(2026, 12, 29, 8))).toEqual([['Heute', 'A', 'B'], ['Morgen', 'C'], ['Do 31.12.', 'D']])
  })

  it('über den Jahreswechsel hinweg', () => {
    expect(tage([
      termin('A', zeit(2026, 12, 31, 18)), termin('B', zeit(2027, 1, 1, 10)), termin('C', zeit(2027, 1, 2, 10)), termin('D', zeit(2027, 1, 3, 10)),
    ], zeit(2026, 12, 31, 12))).toEqual([['Heute', 'A'], ['Morgen', 'B'], ['Sa 02.01.', 'C'], ['So 03.01.', 'D']])
  })

  it('was früher begann und noch läuft, steht unter „Heute“ ganz oben', () => {
    // Kurz nach Mitternacht am Neujahrstag: der eine läuft seit gestern, der andere seit vorgestern.
    expect(tage([
      termin('heute', zeit(2027, 1, 1, 0, 15)), termin('gestern', zeit(2026, 12, 31, 23)), termin('vorgestern', zeit(2026, 12, 30, 22)),
    ], zeit(2027, 1, 1, 0, 5))).toEqual([['Heute', 'vorgestern', 'gestern', 'heute']])
  })

  it('sortiert nach dem Beginn und lässt Tage ohne Termin weg', () => {
    expect(tage([
      termin('spät', zeit(2026, 12, 31, 17)), termin('früh', zeit(2026, 12, 31, 8)), termin('heute', zeit(2026, 12, 29, 20)),
    ], zeit(2026, 12, 29, 8))).toEqual([['Heute', 'heute'], ['Do 31.12.', 'früh', 'spät']])
    expect(tage([], zeit(2026, 12, 29, 8))).toEqual([])
  })

  it('zählt Kalendertage, auch über die Zeitumstellung', () => {
    // Der 29.03. hat in Berlin 23 Stunden, der 25.10. hat 25; sonst wirkt die feste Zone nicht.
    expect(zeit(2026, 3, 30).getTime() - zeit(2026, 3, 29).getTime()).toBe(23 * 3_600_000)
    expect(zeit(2026, 10, 26).getTime() - zeit(2026, 10, 25).getTime()).toBe(25 * 3_600_000)
    expect(tage([termin('A', zeit(2026, 3, 30, 0, 30))], zeit(2026, 3, 29, 0, 10))).toEqual([['Morgen', 'A']])
    expect(tage([termin('A', zeit(2026, 10, 26, 23, 30))], zeit(2026, 10, 25, 0, 10))).toEqual([['Morgen', 'A']])
  })
})

it('der letzte Tag der Liste ist der dritte nach heute', () => {
  expect(letzterTagText(zeit(2026, 12, 28, 12).getTime())).toBe('Donnerstag, 31.12.')
  expect(letzterTagText(zeit(2026, 12, 29, 23, 59).getTime())).toBe('Freitag, 01.01.')
})

it('die Uhrzeit steht zweistellig in Ortszeit; begann der Termin vor heute, steht der Tag davor', () => {
  const jetzt = zeit(2026, 12, 30, 0, 5).getTime()
  const text = (beginn: Date) => beginnText(beginn.toISOString(), jetzt)
  expect(text(zeit(2026, 12, 30, 9, 5))).toBe('09:05')
  expect(text(zeit(2026, 12, 30, 0, 0))).toBe('00:00')
  expect(text(zeit(2026, 12, 31, 9, 5))).toBe('09:05')
  expect(text(zeit(2026, 12, 29, 23, 0))).toBe('gestern 23:00')
  expect(text(zeit(2026, 12, 28, 23, 0))).toBe('28.12. 23:00')
})

it('jeder Stand hat genau den vereinbarten Text', () => {
  expect(TERMIN_STAND_TEXT).toEqual({
    laeuft: 'Aufnahme läuft',
    pausiert: 'Aufnahme pausiert',
    wartet: 'Bot wartet auf Einlass',
    kommt: 'Bot kommt',
    'ohne-bot': 'ohne Bot',
    'kein-link': 'kein Meeting-Link',
    'ohne-aufnahme': 'ohne Aufnahme',
    beendet: 'Aufnahme beendet',
    pruefen: 'bitte nachsehen',
  })
  expect(Object.keys(TERMIN_STAND_TEXT)).toEqual([...flags.TERMIN_STAENDE])
})

it('nur ein Aufruf von „Meetings“ zählt', () => {
  expect(meetingsRufZaehlen(0, { type: 'meetings' })).toBe(1)
  expect(meetingsRufZaehlen(4, { type: 'meetings' })).toBe(5)
  for (const type of ['home', 'chat', 'kalender', 'file']) expect(meetingsRufZaehlen(3, { type })).toBe(3)
})
