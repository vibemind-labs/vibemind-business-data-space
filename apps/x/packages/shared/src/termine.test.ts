import { describe, expect, it } from 'vitest'
import { KALENDER_STAENDE, TERMIN_STAENDE } from './flags.js'
import { ipcSchemas, isPushChannel } from './ipc.js'

const KENNUNG = '0a1b2c3d-1111-5222-8333-444455556666'
const EINTRAG = { kennung: KENNUNG, titel: 'Probe', beginn: '2026-12-29T09:00:00+00:00', ende: '2026-12-29T10:00:00.000Z', stand: 'kommt' }

describe('Termine in Meetings: Kanäle', () => {
  it('ein Termin hat genau diese neun Stände', () => {
    expect(TERMIN_STAENDE).toEqual([
      'laeuft', 'pausiert', 'wartet', 'kommt', 'ohne-bot', 'kein-link', 'ohne-aufnahme', 'beendet', 'pruefen',
    ])
  })

  it('die Liste nennt Kennung, Titel, Zeiten und Stand, nie einen Weg oder Link', () => {
    const { req, res } = ipcSchemas['meetings:termine']
    expect(req.safeParse(null).success).toBe(true)
    expect(req.safeParse({}).success).toBe(false)
    const antwort = { stand: 'da', eintraege: TERMIN_STAENDE.map((stand) => ({ ...EINTRAG, stand })), gesamt: 60, unvollstaendig: true }
    expect(res.parse(antwort)).toEqual(antwort)
    const mitZiel = res.parse({ ...antwort, eintraege: [{ ...EINTRAG, ziel: '/termine/x', link: 'https://example.test' }] })
    expect(mitZiel.eintraege).toEqual([EINTRAG])
    for (const stand of KALENDER_STAENDE) {
      expect(res.safeParse({ stand, eintraege: [], gesamt: 0, unvollstaendig: false }).success).toBe(true)
    }
    expect(res.safeParse({ ...antwort, stand: 'x' }).success).toBe(false)
  })

  it.each([
    ['unbekannter Stand', { stand: 'x' }],
    ['Kennung in Großbuchstaben', { kennung: KENNUNG.toUpperCase() }],
    ['Weg statt Kennung', { kennung: '/termine/x' }],
    ['Beginn ohne Uhrzeit', { beginn: '2026-12-29' }],
    ['Ende ohne Zone', { ende: '2026-12-29T10:00:00' }],
  ])('ein Eintrag mit falschem Feld passt nicht: %s', (_was, falsch) => {
    const { res } = ipcSchemas['meetings:termine']
    expect(res.safeParse({ stand: 'da', eintraege: [{ ...EINTRAG, ...falsch }], gesamt: 1, unvollstaendig: false }).success).toBe(false)
  })

  it('die Lage kennt auch einen Termin', () => {
    const { req } = ipcSchemas['meetings:lage']
    expect(req.parse({ seite: 'termin', kennung: KENNUNG, lage: 'weg' })).toEqual({ seite: 'termin', kennung: KENNUNG, lage: 'weg' })
    expect(req.safeParse({ seite: 'termin', kennung: '/termine/x', lage: 'weg' }).success).toBe(false)
  })

  it('die Liste ist eine Anfrage, kein Push', () => {
    expect(isPushChannel('meetings:termine')).toBe(false)
  })
})
