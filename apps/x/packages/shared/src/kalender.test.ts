import { describe, expect, it } from 'vitest'
import { KALENDER_ARG, KALENDER_STAENDE, kalenderEnabled } from './flags.js'
import { ipcSchemas } from './ipc.js'

describe('Kalender: Schalter und Kanäle', () => {
  it('ist nur mit genau diesem Startargument an', () => {
    expect(KALENDER_ARG).toBe('--vibemind-kalender')
    expect(kalenderEnabled(['electron', KALENDER_ARG])).toBe(true)
    for (const argv of [[], ['electron'], ['--vibemind-kalender=aus'], ['--vibemind-kalender-x']]) {
      expect(kalenderEnabled(argv)).toBe(false)
    }
  })
  it('die Lage hat die Form des Bausteins und keinen Pfad', () => {
    const { req } = ipcSchemas['kalender:lage']
    const flaeche = { x: 272, y: 80, width: 900, height: 600 }
    expect(req.parse({ lage: 'sichtbar', flaeche })).toEqual({ lage: 'sichtbar', flaeche })
    expect(req.parse({ lage: 'weg' })).toEqual({ lage: 'weg' })
    expect(req.safeParse({ lage: 'gross' }).success).toBe(false)
  })
  it('Aktion und Stand kennen nur ihre festen Wörter', () => {
    const { req: aktion } = ipcSchemas['kalender:aktion']
    expect(aktion.safeParse({ aktion: 'in-sales' }).success).toBe(true)
    expect(aktion.safeParse({ aktion: 'erneut' }).success).toBe(true)
    expect(aktion.safeParse({ aktion: 'https://example.test' }).success).toBe(false)
    expect([...KALENDER_STAENDE]).toEqual(['laedt', 'da', 'andere-marke', 'kein-zugang', 'anmelden', 'nicht-erreichbar', 'veraltet'])
    for (const stand of KALENDER_STAENDE) expect(ipcSchemas['kalender:stand'].req.safeParse({ stand }).success).toBe(true)
    expect(ipcSchemas['kalender:stand'].req.safeParse({ stand: 'x' }).success).toBe(false)
  })
})
