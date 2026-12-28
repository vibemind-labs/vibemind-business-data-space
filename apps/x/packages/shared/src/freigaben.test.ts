import { describe, expect, it } from 'vitest'
import { isEmbedMirrored } from './embed-channels.js'
import { FREIGABEN_ARG, KALENDER_ARG, KALENDER_STAENDE, freigabenEnabled, kalenderEnabled } from './flags.js'
import { ipcSchemas, isPushChannel } from './ipc.js'

const EINTRAG = { kennung: 'entwurf-1a2b', art: 'WhatsApp', titel: 'Probe', seit: '2026-12-28T10:00:00+00:00', gescheitert: false }

describe('Freigaben: Schalter und Kanäle', () => {
  it('ist nur mit genau diesem Startargument an, unabhängig vom Kalender', () => {
    expect(FREIGABEN_ARG).toBe('--vibemind-freigaben')
    expect(freigabenEnabled(['electron', FREIGABEN_ARG])).toBe(true)
    for (const argv of [[], ['electron'], [KALENDER_ARG], ['--vibemind-freigaben=aus'], ['--vibemind-freigaben-x']]) {
      expect(freigabenEnabled(argv)).toBe(false)
    }
    expect(kalenderEnabled([FREIGABEN_ARG])).toBe(false)
  })

  it('die Liste nennt Kennung, Art, Titel und Zeit, nie ein Ziel', () => {
    const { req, res } = ipcSchemas['freigaben:liste']
    expect(req.safeParse(null).success).toBe(true)
    const antwort = { stand: 'da', eintraege: [EINTRAG, { ...EINTRAG, seit: null, gescheitert: true }], gesamt: 7, unvollstaendig: true }
    expect(res.parse(antwort)).toEqual(antwort)
    const mitZiel = res.parse({ ...antwort, eintraege: [{ ...EINTRAG, ziel: '/freigaben' }] })
    expect(mitZiel.eintraege).toEqual([EINTRAG])
    for (const stand of KALENDER_STAENDE) {
      expect(res.safeParse({ stand, eintraege: [], gesamt: 0, unvollstaendig: false }).success).toBe(true)
    }
    expect(res.safeParse({ ...antwort, stand: 'x' }).success).toBe(false)
  })

  it('die Lage trägt die Kennung und die Form des Bausteins', () => {
    const { req } = ipcSchemas['freigaben:lage']
    const flaeche = { x: 272, y: 80, width: 900, height: 600 }
    expect(req.parse({ kennung: 'mails', lage: 'sichtbar', flaeche })).toEqual({ kennung: 'mails', lage: 'sichtbar', flaeche })
    expect(req.parse({ kennung: 'mails', lage: 'weg' })).toEqual({ kennung: 'mails', lage: 'weg' })
    expect(req.safeParse({ lage: 'weg' }).success).toBe(false)
    for (const kennung of ['', 'a'.repeat(81), '/freigaben', 'https://example.test', 'a b']) {
      expect(req.safeParse({ kennung, lage: 'weg' }).success).toBe(false)
    }
  })

  it('Aktion und Stand kennen nur ihre festen Wörter', () => {
    const { req: aktion } = ipcSchemas['freigaben:aktion']
    for (const wort of ['in-sales', 'erneut']) expect(aktion.safeParse({ aktion: wort }).success).toBe(true)
    expect(aktion.safeParse({ aktion: 'freigeben' }).success).toBe(false)
    const { req: stand } = ipcSchemas['freigaben:stand']
    for (const wort of KALENDER_STAENDE) expect(stand.safeParse({ stand: wort }).success).toBe(true)
    expect(stand.safeParse({ stand: 'x' }).success).toBe(false)
  })

  it('der Stand ist ein Push, den Rowboat nie in die Einbettung spiegelt', () => {
    expect(isPushChannel('freigaben:stand')).toBe(true)
    expect(isPushChannel('freigaben:liste')).toBe(false)
    expect(isEmbedMirrored('freigaben:stand')).toBe(false)
  })
})
