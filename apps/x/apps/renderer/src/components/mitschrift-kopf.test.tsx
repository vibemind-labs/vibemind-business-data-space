import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => ({ an: true }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get MEETINGS_ENABLED() { return schalter.an },
}))
import { MitschriftKopf } from './mitschrift-kopf'

const MITSCHRIFT = { kennung: '0a1b2c3d-1111-4222-8333-444455556666', titel: 'Probe', datum: '2026-12-28', handbuch: false }
const onSeite = vi.fn()
const onAnmerkung = vi.fn()
const zeigen = (mitschrift: typeof MITSCHRIFT | null = MITSCHRIFT) =>
  render(<MitschriftKopf mitschrift={mitschrift} onSeite={onSeite} onAnmerkung={onAnmerkung} />)
const knoepfe = () => screen.queryAllByRole('button').map((b) => b.textContent)

beforeEach(() => { schalter.an = true; onSeite.mockClear(); onAnmerkung.mockClear() })
afterEach(cleanup)

describe('MitschriftKopf', () => {
  it('sagt, woher die Notiz kommt, und bietet Bericht und Anmerkung an', () => {
    zeigen()
    expect(screen.getByRole('status').textContent).toBe('Mitschrift aus Sales, hier nur zum Lesen.')
    expect(knoepfe()).toEqual(['Bericht öffnen', 'Anmerkung schreiben'])
    fireEvent.click(screen.getByRole('button', { name: 'Bericht öffnen' }))
    expect(onSeite.mock.calls).toEqual([['bericht']])
    fireEvent.click(screen.getByRole('button', { name: 'Anmerkung schreiben' }))
    expect(onAnmerkung).toHaveBeenCalledTimes(1)
  })

  it('das Handbuch nur, wenn es eins gibt', () => {
    zeigen({ ...MITSCHRIFT, handbuch: true })
    fireEvent.click(screen.getByRole('button', { name: 'Handbuch öffnen' }))
    expect(onSeite.mock.calls).toEqual([['handbuch']])
  })

  it('ohne Schalter bleibt nur der Satz', () => {
    schalter.an = false
    zeigen({ ...MITSCHRIFT, handbuch: true })
    expect(screen.getByRole('status').textContent).toBe('Mitschrift aus Sales, hier nur zum Lesen.')
    expect(knoepfe()).toEqual([])
  })

  it('ohne lesbare Kennung bleibt nur der Satz, und nie gibt es einen Weg zum Bearbeiten', () => {
    zeigen(null)
    expect(screen.getByRole('status')).toBeTruthy()
    expect(knoepfe()).toEqual([])
  })
})
