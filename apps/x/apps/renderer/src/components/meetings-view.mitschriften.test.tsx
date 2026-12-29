import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/settings-dialog', () => ({ SettingsDialog: () => null }))
import { MeetingsView } from './meetings-view'

type Datei = [pfad: string, mtimeMs: number]
let ordner: Record<string, Datei[] | undefined> = {}
let gelesen: string[] = []
let kaputt: string[] = []
let melden: (e: unknown) => void = () => {}
const onOpenNote = vi.fn()

const AUFNAHME: Datei = ['knowledge/Meetings/rowboat/2026-12-27/Eigene_Aufnahme.md', 900]
const KURS: Datei = ['knowledge/Mitschriften/Kurse/2026-12-28 Kurs, erste Stunde.md', 100]
const TERMIN: Datei = ['knowledge/Mitschriften/Kundentermine/2026-12-22 Kunden_termin (0a1b2c3d).md', 950]

beforeEach(() => {
  ordner = {}
  gelesen = []
  kaputt = []
  onOpenNote.mockClear()
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { path: string }) => {
        if (kanal === 'oauth:getState') return { config: { google: { connected: true } } }
        if (kanal === 'workspace:exists') return { exists: ordner[a.path] !== undefined }
        if (kanal === 'workspace:readdir') {
          gelesen.push(a.path)
          if (kaputt.includes(a.path)) throw new Error('gesperrt')
          const dateien = ordner[a.path]
          if (!dateien) throw new Error('fehlt')
          return dateien.map(([path, mtimeMs]) => ({ path, name: path.split('/').at(-1), kind: 'file', stat: { mtimeMs } }))
        }
        return []
      },
      // Auch die Liste der Termine hört zu; beide bekommen die Meldung.
      on: (kanal: string, fn: (e: unknown) => void) => {
        if (kanal !== 'workspace:didChange') return () => {}
        const bisher = melden
        melden = (e) => { bisher(e); fn(e) }
        return () => {}
      },
      send: () => {},
    },
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); melden = () => {} })

const zeigen = () => render(
  <MeetingsView onOpenNote={onOpenNote} onTakeMeetingNotes={vi.fn()} meetingState="idle" meetingSummarizing={false} />,
)
const zeilen = async () => {
  await screen.findByRole('table')
  return screen.getAllByRole('row').slice(1).map((r) => [...r.querySelectorAll('td')].slice(0, -1).map((z) => z.textContent))
}
const kopfzeile = () => screen.getAllByRole('columnheader').map((z) => z.textContent)
const tag = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

describe('Notizen in Meetings', () => {
  it('führt Aufnahmen und Mitschriften zusammen, neuester Tag oben, mit Art und Titel ohne Datum', async () => {
    ordner = { 'knowledge/Meetings': [AUFNAHME], 'knowledge/Mitschriften': [TERMIN, KURS] }
    zeigen()
    expect(await zeilen()).toEqual([
      ['Kurs, erste Stunde', 'Kurse', tag('2026-12-28')],
      ['Eigene Aufnahme', '', tag('2026-12-27')],
      ['Kunden_termin (0a1b2c3d)', 'Kundentermine', tag('2026-12-22')],
    ])
    expect(kopfzeile()).toEqual(['Note', 'Art', 'Date', 'Updated'])
    fireEvent.click(screen.getByRole('button', { name: 'Kurs, erste Stunde' }))
    expect(onOpenNote).toHaveBeenCalledWith(KURS[0])
  })

  it('am selben Tag steht die zuletzt geänderte oben', async () => {
    ordner = {
      'knowledge/Meetings': [['knowledge/Meetings/rowboat/2026-12-28/Mitte.md', 200]],
      'knowledge/Mitschriften': [KURS, ['knowledge/Mitschriften/Kurse/2026-12-28 Oben.md', 300]],
    }
    zeigen()
    expect((await zeilen()).map(([name]) => name)).toEqual(['Oben', 'Mitte', 'Kurs, erste Stunde'])
  })

  it('eine Aufnahme ohne Tag im Pfad reiht sich nach ihrer Änderung ein', async () => {
    const mittags = new Date(2026, 11, 25, 12).getTime()
    ordner = { 'knowledge/Meetings': [['knowledge/Meetings/lose.md', mittags]], 'knowledge/Mitschriften': [KURS, TERMIN] }
    zeigen()
    expect((await zeilen()).map(([name, , datum]) => [name, datum])).toEqual([
      ['Kurs, erste Stunde', tag('2026-12-28')], ['lose', '—'], ['Kunden_termin (0a1b2c3d)', tag('2026-12-22')],
    ])
  })

  it('zeigt weder Anmerkungen noch Vorbereitungen', async () => {
    ordner = {
      'knowledge/Meetings': [['knowledge/Meetings/prep/2026-12-30 Vorbereitung.md', 1]],
      'knowledge/Mitschriften': [KURS, ['knowledge/Mitschriften/Anmerkungen/2026-12-28 Kurs (0a1b2c3d).md', 999]],
    }
    zeigen()
    expect((await zeilen()).map(([name]) => name)).toEqual(['Kurs, erste Stunde'])
  })

  it('nur Mitschriften: der fehlende Ordner der Aufnahmen ist kein Fehler', async () => {
    ordner = { 'knowledge/Mitschriften': [KURS] }
    zeigen()
    expect(await zeilen()).toHaveLength(1)
    expect(gelesen).not.toContain('knowledge/Meetings')
  })

  it('ohne Mitschriften ist die Liste wie bisher: nach Änderung sortiert und ohne die Spalte', async () => {
    ordner = { 'knowledge/Meetings': [['knowledge/Meetings/rowboat/2026-12-20/Alt.md', 999], AUFNAHME] }
    zeigen()
    expect(await zeilen()).toEqual([['Alt', tag('2026-12-20')], ['Eigene Aufnahme', tag('2026-12-27')]])
    expect(kopfzeile()).toEqual(['Note', 'Date', 'Updated'])
  })

  it.each([
    ['knowledge/Mitschriften', 'Eigene Aufnahme', 'Mitschriften ließen sich nicht laden.'],
    ['knowledge/Meetings', 'Kurs, erste Stunde', 'Could not load meeting notes.'],
  ])('lässt sich %s nicht lesen, steht der andere Ordner trotzdem da, mit Hinweis', async (pfad, name, satz) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ordner = { 'knowledge/Meetings': [AUFNAHME], 'knowledge/Mitschriften': [KURS] }
    kaputt = [pfad]
    zeigen()
    expect((await zeilen()).map(([n]) => n)).toEqual([name])
    expect(screen.getByText(satz)).toBeTruthy()
  })

  it('lässt sich keiner lesen, steht da ein Fehler und nicht „noch keine Notizen“', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ordner = { 'knowledge/Meetings': [AUFNAHME], 'knowledge/Mitschriften': [KURS] }
    kaputt = ['knowledge/Meetings', 'knowledge/Mitschriften']
    zeigen()
    expect(await screen.findByText(/Could not load meeting notes\./)).toBeTruthy()
    expect(screen.queryByText(/No meeting notes yet/)).toBeNull()
  })

  it('ohne beide Ordner steht der Hinweis da, kein Fehler', async () => {
    zeigen()
    expect(await screen.findByText(/No meeting notes yet/)).toBeTruthy()
    expect(gelesen).toEqual([])
  })

  it.each([
    [{ type: 'created', path: KURS[0] }],
    [{ type: 'moved', from: 'knowledge/x.md', to: KURS[0] }],
    [{ type: 'bulkChanged', paths: [KURS[0]] }],
  ])('lädt bei einer Änderung unter Mitschriften neu: %j', async (ereignis) => {
    zeigen()
    await screen.findByText(/No meeting notes yet/)
    ordner = { 'knowledge/Mitschriften': [KURS] }
    act(() => melden({ type: 'changed', path: 'knowledge/Notes/x.md' }))
    await act(() => new Promise<void>((r) => setTimeout(r, 260)))
    expect(gelesen).toEqual([])
    act(() => melden(ereignis))
    await waitFor(() => expect(screen.getByText('Kurs, erste Stunde')).toBeTruthy())
  })
})
