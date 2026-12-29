import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => ({ an: true }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get MEETINGS_ENABLED() { return schalter.an },
}))
vi.mock('@/components/settings-dialog', () => ({ SettingsDialog: () => null }))
import { KeepAliveSection } from './keep-alive-section'
import { MeetingsSeite } from './meetings-seite'

const A = '0a1b2c3d-1111-5222-8333-444455556666'
const FLAECHE = { x: 272, y: 120, width: 900, height: 600 }
const NOTIZ = 'knowledge/Mitschriften/Kurse/2026-12-28 Kurs.md'
const TERMIN = { kennung: A, titel: 'Probetermin', beginn: '2026-12-29T09:00:00Z', ende: '2026-12-29T10:00:00Z', stand: 'laeuft' }
let calls: Array<[string, unknown]> = []
let hoerer = new Set<(e: { stand: string }) => void>()
let eintraege = [TERMIN]
let lageOk = true
const onOpenNote = vi.fn()
const onTakeMeetingNotes = vi.fn()

beforeEach(() => {
  schalter.an = true
  calls = []
  hoerer = new Set()
  eintraege = [TERMIN]
  lageOk = true
  onOpenNote.mockClear()
  onTakeMeetingNotes.mockClear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.isConnected && this.dataset.testid === 'termin-flaeche' ? new DOMRect(272, 120, 900, 600) : new DOMRect()
  })
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { path?: string } | null) => {
        calls.push([kanal, a])
        if (kanal === 'meetings:termine') return { stand: 'da', eintraege, gesamt: eintraege.length, unvollstaendig: false }
        if (kanal === 'meetings:lage') return { ok: lageOk }
        if (kanal === 'oauth:getState') return { config: { google: { connected: true } } }
        if (kanal === 'workspace:exists') return { exists: a?.path === 'knowledge/Mitschriften' }
        if (kanal === 'workspace:readdir') return [{ path: NOTIZ, name: '2026-12-28 Kurs.md', kind: 'file', stat: { mtimeMs: 1 } }]
        return { ok: true }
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

const seite = (meetingsRufe = 0) => (
  <MeetingsSeite
    meetingsRufe={meetingsRufe}
    onOpenNote={onOpenNote}
    onTakeMeetingNotes={onTakeMeetingNotes}
    meetingState="idle"
    onOpenKalender={vi.fn()}
  />
)
const zeile = () => screen.findByRole('button', { name: /Probetermin/ })
const oeffnen = async () => { fireEvent.click(await zeile()); await screen.findByTestId('termin-flaeche') }
const meetingsCalls = () => calls.filter(([c]) => c.startsWith('meetings:'))
const googleCalls = () => calls.filter(([c, a]) => c === 'oauth:getState' || JSON.stringify(a)?.includes('calendar_sync'))
const WEG = ['meetings:lage', { seite: 'termin', kennung: A, lage: 'weg' }]

describe('MeetingsSeite', () => {
  it('ohne Schalter ist sie die Seite wie bisher: Google-Liste, keine Anfrage an Sales', async () => {
    schalter.an = false
    render(seite())
    expect(await screen.findByText('Coming up')).toBeTruthy()
    await screen.findByRole('button', { name: 'Kurs' })
    expect(screen.queryByText('Kommende Termine')).toBeNull()
    expect(meetingsCalls()).toEqual([])
    expect(googleCalls()).not.toEqual([])
  })

  it('mit Schalter stehen die Termine aus Sales über den Notizen; Google und calendar_sync liest niemand', async () => {
    render(seite())
    const termin = await zeile()
    const notiz = await screen.findByRole('button', { name: 'Kurs' })
    expect(termin.compareDocumentPosition(notiz) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('Coming up')).toBeNull()
    expect(googleCalls()).toEqual([])
    fireEvent.click(notiz)
    expect(onOpenNote).toHaveBeenCalledWith(NOTIZ)
    fireEvent.click(screen.getByRole('button', { name: 'Take meeting notes' }))
    expect(onTakeMeetingNotes).toHaveBeenCalledTimes(1)
  })

  it('ein Klick ersetzt die Seite durch das Blatt; die Liste ruht so lange', async () => {
    render(seite())
    await oeffnen()
    expect(screen.queryByRole('heading', { name: 'Meetings' })).toBeNull()
    await waitFor(() => expect(meetingsCalls().at(-1)).toEqual(['meetings:lage', { seite: 'termin', kennung: A, lage: 'sichtbar', flaeche: FLAECHE }]))
    // Immer hört nur einer zu: das Blatt, solange es offen ist, sonst die Liste.
    expect(hoerer.size).toBe(1)
    calls = []
    act(() => { window.dispatchEvent(new Event('focus')) })
    act(() => hoerer.forEach((fn) => fn({ stand: 'laedt' })))
    expect(calls).toEqual([])
  })

  it('zurück: erst „weg“, dann die frisch geholte Liste', async () => {
    render(seite())
    await oeffnen()
    calls = []
    eintraege = [{ ...TERMIN, titel: 'Nächster', stand: 'beendet' }]
    fireEvent.click(screen.getByRole('button', { name: '‹ Meetings' }))
    expect(screen.queryByText('Probetermin')).toBeNull()
    await screen.findByRole('button', { name: /Nächster/ })
    // Auch eine späte Lage (nächste Bilder) darf nach „weg“ nicht mehr kommen.
    await act(() => new Promise<void>((fertig) => setTimeout(fertig, 60)))
    expect(meetingsCalls()).toEqual([WEG, ['meetings:termine', null]])
    expect(screen.getByRole('heading', { name: 'Meetings' })).toBeTruthy()
  })

  it('verschwindet der Termin zwischen Anzeigen und Klick, erklärt es ein Satz, und die Seite bleibt bedienbar', async () => {
    render(seite())
    await zeile()
    lageOk = false
    eintraege = []
    await oeffnen()
    await screen.findByText('Dieser Termin steht nicht mehr in der Liste. Unter „Meetings“ siehst du den aktuellen Stand.')
    fireEvent.click(screen.getByRole('button', { name: '‹ Meetings' }))
    expect(await screen.findByText(/^Keine Termine mit Kunden oder Lernenden bis /)).toBeTruthy()
  })

  it('ein Aufruf von „Meetings“ führt vom Blatt zur Liste; danach öffnet eine Zeile wieder', async () => {
    const { rerender } = render(seite(0))
    await oeffnen()
    calls = []
    rerender(seite(1))
    await zeile()
    expect(screen.queryByTestId('termin-flaeche')).toBeNull()
    expect(meetingsCalls()).toEqual([WEG, ['meetings:termine', null]])
    await oeffnen()
  })

  it('wechselt Rowboat den Bereich, schließt das Blatt, und beim Zurückkommen steht die Liste da', async () => {
    const bereich = (vorn: boolean) => <KeepAliveSection visible={vorn}>{seite()}</KeepAliveSection>
    const { rerender } = render(bereich(true))
    await oeffnen()
    rerender(bereich(false))
    await waitFor(() => expect(meetingsCalls().at(-1)).toEqual(WEG))
    calls = []
    rerender(bereich(true))
    await zeile()
    expect(screen.queryByTestId('termin-flaeche')).toBeNull()
    // Das Blatt blitzt auch nicht kurz auf.
    expect(meetingsCalls()).toEqual([['meetings:termine', null]])
  })
})
