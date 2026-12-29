import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MitschriftBlatt } from './mitschrift-blatt'

const A = '0a1b2c3d-1111-4222-8333-444455556666'
const B = 'ffffffff-1111-4222-8333-444455556666'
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
    return this.isConnected && this.dataset.testid === 'mitschrift-flaeche' ? new DOMRect(272, 120, 900, 600) : new DOMRect()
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
const bilder = () => act(() => new Promise<void>((fertig) => setTimeout(fertig, 60)))
const blatt = (seite: 'bericht' | 'handbuch', kennung = A) => <MitschriftBlatt seite={seite} kennung={kennung} onZurueck={onZurueck} />

describe('MitschriftBlatt', () => {
  it('meldet Seite, Kennung und Fläche und beim Schließen „weg“', async () => {
    const { unmount } = render(blatt('bericht'))
    expect(screen.getByRole('status').textContent).toBe('Bericht wird geladen …')
    expect(calls).toEqual([['meetings:lage', { seite: 'bericht', kennung: A, lage: 'sichtbar', flaeche: FLAECHE }]])
    melde('da')
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'In Sales öffnen' }))
    expect(calls.at(-1)).toEqual(['meetings:aktion', { aktion: 'in-sales' }])
    fireEvent.click(screen.getByRole('button', { name: '‹ Mitschrift' }))
    expect(onZurueck).toHaveBeenCalledTimes(1)
    calls = []
    unmount()
    await bilder()
    expect(calls).toEqual([['meetings:lage', { seite: 'bericht', kennung: A, lage: 'weg' }]])
    expect(hoerer.size).toBe(0)
  })

  it.each([
    ['die Kennung', blatt('bericht', B), { seite: 'bericht', kennung: B }],
    ['die Seite', blatt('handbuch'), { seite: 'handbuch', kennung: A }],
  ])('wechselt %s, kommt für die vorige nur noch „weg“', async (_was, danach, neu) => {
    const { rerender } = render(blatt('bericht'))
    melde('da')
    // Etwas ändert sich im selben Augenblick: eine geplante Messung der vorigen darf nicht nachkommen.
    document.body.append(document.createElement('div'))
    calls = []
    rerender(danach)
    // Das neue Blatt beginnt von vorn und erbt keinen Zustand.
    expect(screen.getByRole('status').textContent).toMatch(/wird geladen …$/)
    window.document.body.dataset.state = 'neu'
    await bilder()
    delete window.document.body.dataset.state
    expect(calls).toEqual([
      ['meetings:lage', { seite: 'bericht', kennung: A, lage: 'weg' }],
      ['meetings:lage', { ...neu, lage: 'sichtbar', flaeche: FLAECHE }],
    ])
  })

  it('eine späte Ablehnung der vorigen ändert am neuen Blatt nichts', async () => {
    let ablehnen: (r: { ok: boolean }) => void = () => {}
    lageAntwort = () => new Promise((r) => { ablehnen = r })
    const { rerender } = render(blatt('bericht'))
    const alt = ablehnen
    lageAntwort = async () => ({ ok: true })
    rerender(blatt('bericht', B))
    melde('da')
    await act(async () => { alt({ ok: false }) })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('kennt die App die Seite nicht mehr, steht das da und nicht „nicht erreichbar“', async () => {
    lageAntwort = async () => ({ ok: false })
    render(blatt('bericht'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Diese Seite ist hier nicht mehr abrufbar.'))
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
  })

  it.each([
    ['andere-marke', 'Diese Mitschrift gehört zu einer anderen Marke'],
    ['kein-zugang', 'Kein Zugang zu Sales'],
    ['anmelden', 'Bitte in Sales anmelden'],
    ['nicht-erreichbar', 'Sales ist nicht erreichbar'],
    ['veraltet', 'Dieses Sales kann Mitschriften hier noch nicht zeigen'],
  ])('sagt bei „%s“, was los ist', (stand, satz) => {
    render(blatt('handbuch'))
    expect(screen.getByRole('status').textContent).toBe('Handbuch wird geladen …')
    melde(stand)
    expect(screen.getByRole('status').textContent).toBe(satz)
  })
})
