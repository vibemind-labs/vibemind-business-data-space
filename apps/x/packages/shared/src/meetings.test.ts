import { describe, expect, it } from 'vitest'
import { isEmbedMirrored } from './embed-channels.js'
import { FREIGABEN_ARG, KALENDER_ARG, KALENDER_STAENDE, MEETINGS_ARG, freigabenEnabled, kalenderEnabled, meetingsEnabled } from './flags.js'
import { ipcSchemas, isPushChannel } from './ipc.js'

const KENNUNG = '0a1b2c3d-1111-4222-8333-444455556666'

describe('Meetings: Schalter und Kanäle', () => {
  it('ist nur mit genau diesem Startargument an, unabhängig von Kalender und Freigaben', () => {
    expect(MEETINGS_ARG).toBe('--vibemind-meetings')
    expect(meetingsEnabled(['electron', MEETINGS_ARG])).toBe(true)
    for (const argv of [[], ['electron'], [KALENDER_ARG, FREIGABEN_ARG], ['--vibemind-meetings=aus'], ['--vibemind-meetings-x']]) {
      expect(meetingsEnabled(argv)).toBe(false)
    }
    expect(kalenderEnabled([MEETINGS_ARG])).toBe(false)
    expect(freigabenEnabled([MEETINGS_ARG])).toBe(false)
  })

  it('die Lage trägt Seite, Kennung und die Form des Bausteins', () => {
    const { req } = ipcSchemas['meetings:lage']
    const flaeche = { x: 272, y: 80, width: 900, height: 600 }
    for (const seite of ['bericht', 'handbuch']) {
      expect(req.parse({ seite, kennung: KENNUNG, lage: 'sichtbar', flaeche })).toEqual({ seite, kennung: KENNUNG, lage: 'sichtbar', flaeche })
    }
    expect(req.parse({ seite: 'bericht', kennung: KENNUNG, lage: 'weg' })).toEqual({ seite: 'bericht', kennung: KENNUNG, lage: 'weg' })
    expect(req.safeParse({ seite: 'akte', kennung: KENNUNG, lage: 'weg' }).success).toBe(false)
    expect(req.safeParse({ kennung: KENNUNG, lage: 'weg' }).success).toBe(false)
    for (const kennung of ['', '0a1b2c3d', KENNUNG.toUpperCase(), `${KENNUNG}&seite=x`, '/mitschriften']) {
      expect(req.safeParse({ seite: 'bericht', kennung, lage: 'weg' }).success).toBe(false)
    }
  })

  it('Aktion und Stand kennen nur ihre festen Wörter', () => {
    const { req: aktion } = ipcSchemas['meetings:aktion']
    for (const wort of ['in-sales', 'erneut']) expect(aktion.safeParse({ aktion: wort }).success).toBe(true)
    expect(aktion.safeParse({ aktion: 'loeschen' }).success).toBe(false)
    const { req: stand } = ipcSchemas['meetings:stand']
    for (const wort of KALENDER_STAENDE) expect(stand.safeParse({ stand: wort }).success).toBe(true)
    expect(stand.safeParse({ stand: 'x' }).success).toBe(false)
  })

  it('der Stand ist ein Push, den Rowboat nie in die Einbettung spiegelt', () => {
    expect(isPushChannel('meetings:stand')).toBe(true)
    expect(isPushChannel('meetings:lage')).toBe(false)
    expect(isEmbedMirrored('meetings:stand')).toBe(false)
  })
})
