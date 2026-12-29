import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TerminBlatt } from './termin-blatt'

const A = '0a1b2c3d-1111-5222-8333-444455556666'
const FLAECHE = { x: 272, y: 120, width: 900, height: 600 }
let calls: Array<[string, unknown]> = []
let hoerer = new Set<(e: { stand: string }) => void>()
let lageAntwort: () => Promise<unknown> = async () => ({ ok: true })

beforeEach(() => {
  calls = []
  hoerer = new Set()
  lageAntwort = async () => ({ ok: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.isConnected && this.dataset.testid === 'termin-flaeche' ? new DOMRect(272, 120, 900, 600) : new DOMRect()
  })
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: unknown) => {
        calls.push([kanal, a])
        return kanal === 'meetings:lage' ? lageAntwort() : { ok: true }
      },
      on: (kanal: string, fn: (e: { stand: string }) => void) => {
        if (kanal === 'meetings:stand') hoerer.add(fn)
        return () => { hoerer.delete(fn) }
      },
      send: () => {},
    },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const onZurueck = vi.fn()
const melde = (stand: string) => act(() => hoerer.forEach((fn) => fn({ stand })))
const satz = () => screen.getByRole('status').textContent

describe('TerminBlatt', () => {
  it('meldet Seite, Kennung und Fläche, führt zurück und meldet beim Schließen „weg“', () => {
    const { unmount } = render(<TerminBlatt kennung={A} onZurueck={onZurueck} />)
    expect(satz()).toBe('Termin wird geladen …')
    expect(calls).toEqual([['meetings:lage', { seite: 'termin', kennung: A, lage: 'sichtbar', flaeche: FLAECHE }]])
    melde('da')
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'In Sales öffnen' }))
    expect(calls.at(-1)).toEqual(['meetings:aktion', { aktion: 'in-sales' }])
    fireEvent.click(screen.getByRole('button', { name: '‹ Meetings' }))
    expect(onZurueck).toHaveBeenCalledTimes(1)
    unmount()
    expect(calls.at(-1)).toEqual(['meetings:lage', { seite: 'termin', kennung: A, lage: 'weg' }])
    expect(hoerer.size).toBe(0)
  })

  it('bricht die Verbindung ab, sagt es, dass Pause oder Notbremse vielleicht nicht ankam, und „Erneut versuchen“ meldet nur das', () => {
    render(<TerminBlatt kennung={A} onZurueck={onZurueck} />)
    melde('da')
    melde('nicht-erreichbar')
    expect(satz()).toBe('Sales ist nicht erreichbar. Hast du gerade Pause, Weiter oder Notbremse gedrückt? Dann ist unklar, ob es ankam. Sieh mit „Erneut versuchen“ nach oder nimm den Bot im Meeting selbst heraus.')
    // Der lange Satz bricht auch auf breiten Fenstern um.
    expect(screen.getByRole('status').className).toContain('max-w-prose')
    calls = []
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(calls).toEqual([['meetings:aktion', { aktion: 'erneut' }]])
  })

  it('steht der Termin nicht mehr in der Liste, erklärt es ein Satz, und der Weg zurück bleibt', async () => {
    lageAntwort = async () => ({ ok: false })
    render(<TerminBlatt kennung={A} onZurueck={onZurueck} />)
    await waitFor(() => expect(satz()).toBe('Dieser Termin steht nicht mehr in der Liste. Unter „Meetings“ siehst du den aktuellen Stand.'))
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
    expect(screen.getByRole('button', { name: '‹ Meetings' })).toBeTruthy()
  })

  it.each([
    ['andere-marke', 'Termine gibt es nur bei der Marke, zu der Sales gehört'],
    ['kein-zugang', 'Kein Zugang zu Sales'],
    ['anmelden', 'Bitte in Sales anmelden'],
    ['veraltet', 'Dieses Sales kann Termine hier noch nicht zeigen'],
  ])('sagt bei „%s“, was los ist', (stand, text) => {
    render(<TerminBlatt kennung={A} onZurueck={onZurueck} />)
    melde(stand)
    expect(satz()).toBe(text)
  })
})
