import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Baut die echte App.tsx auf; nur Leisten, Editor und die Liste, aus der man Notizen öffnet, sind Attrappen.
const kern = vi.hoisted(() => {
  const k = {
    dateien: new Map<string, string>(),
    geschrieben: [] as Array<[string, string]>,
    lesen: null as null | ((pfad: string) => Promise<{ data: string }> | null),
    hoerer: new Set<(e: unknown) => void>(),
  }
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { path: string; data: string }) => {
        if (kanal === 'workspace:readFile') {
          const eigen = k.lesen?.(a.path)
          if (eigen) return eigen
          const data = k.dateien.get(a.path)
          if (data === undefined) throw new Error('ENOENT')
          return { data }
        }
        if (kanal === 'workspace:writeFile') {
          k.geschrieben.push([a.path, a.data])
          k.dateien.set(a.path, a.data)
          return {}
        }
        if (kanal === 'workspace:exists') return { exists: k.dateien.has(a.path) }
        if (kanal === 'workspace:readdir') return []
        // Alles andere antwortet nie: diese Teile der App bleiben im Ladezustand.
        return new Promise(() => {})
      },
      on: (kanal: string, fn: (e: unknown) => void) => {
        if (kanal !== 'workspace:didChange') return () => {}
        k.hoerer.add(fn)
        return () => { k.hoerer.delete(fn) }
      },
      send: () => {},
    },
  })
  return k
})
// Die ganze App aufzubauen dauert unter Last länger als die üblichen fünf Sekunden.
vi.setConfig({ testTimeout: 30_000 })

const A = 'knowledge/Notes/A.md'
const B = 'knowledge/Notes/B.md'
const M = 'knowledge/Mitschriften/Kurse/2026-12-28 Probe.md'

vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/components/dock-sidebar', () => ({ DockSidebar: () => null, DOCK_GUTTER_PX: 0, LAST_SPACE_STORAGE_KEY: 'x' }))
vi.mock('@/components/sidebar-content', () => ({
  SidebarContentPanel: (p: { onOpenMeetings: () => void }) => <button onClick={p.onOpenMeetings}>Meetings</button>,
}))
vi.mock('@/components/meetings-view', () => ({
  MeetingsView: (p: { onOpenNote: (pfad: string) => void }) => (
    <>{[A, B, M].map((pfad) => <button key={pfad} onClick={() => p.onOpenNote(pfad)}>{`öffne ${pfad}`}</button>)}</>
  ),
}))
vi.mock('@/components/markdown-editor', () => ({
  MarkdownEditor: (p: {
    content: string
    editable: boolean
    onChange: (text: string) => void
    onFrontmatterChange: (kopf: string) => void
  }) => (
    <>
      <textarea aria-label="Editor" value={p.content} readOnly={!p.editable} onChange={(e) => p.onChange(e.target.value)} />
      <button onClick={() => p.onFrontmatterChange('---\nneu: ja\n---')}>Kopf ändern</button>
    </>
  ),
}))
import { ThemeProvider } from '@/contexts/theme-context'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  kern.dateien = new Map([[A, 'Text von A'], [B, 'Text von B']])
  kern.geschrieben = []
  kern.lesen = null
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const warte = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const editor = () => screen.queryByLabelText<HTMLTextAreaElement>('Editor')
const tippe = (text: string) => { const e = editor(); if (e) fireEvent.change(e, { target: { value: text } }) }

const SATZ = 'Diese Notiz ließ sich nicht öffnen. Vielleicht wurde sie gerade verschoben oder gelöscht.'
const inMeetings = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Meetings' }))
  await screen.findByRole('button', { name: `öffne ${A}` })
}
/** Öffnet eine Notiz; die Liste bleibt danach eingehängt, ihre Knöpfe wechseln direkt von Notiz zu Notiz. */
const oeffne = (pfad: string) => fireEvent.click(screen.getByRole('button', { name: `öffne ${pfad}`, hidden: true }))
const starteMitA = async () => {
  render(<ThemeProvider><App /></ThemeProvider>)
  await inMeetings()
  oeffne(A)
  await waitFor(() => expect(editor()?.value).toBe('Text von A'))
}

describe('Eine Notiz lässt sich nicht laden', () => {
  it('danach Getipptes landet weder in der vorigen Notiz noch in einer neuen', async () => {
    await starteMitA()
    kern.dateien.delete(B)
    oeffne(B)
    await warte(50)
    tippe('gehört nirgendwohin')
    await warte(700)
    expect(kern.geschrieben).toEqual([])
    expect(kern.dateien.get(A)).toBe('Text von A')
  })

  it('auch nicht, wenn vorher keine Notiz offen war', async () => {
    render(<ThemeProvider><App /></ThemeProvider>)
    await inMeetings()
    kern.dateien.delete(B)
    oeffne(B)
    await warte(50)
    tippe('gehört nirgendwohin')
    await warte(700)
    expect(kern.geschrieben).toEqual([])
  })

  it('statt eines leeren Editors steht da, was los ist, bis eine andere Notiz offen ist', async () => {
    await starteMitA()
    kern.dateien.delete(B)
    oeffne(B)
    expect(await screen.findByText(SATZ)).toBeTruthy()
    expect(editor()).toBeNull()
    oeffne(A)
    await waitFor(() => expect(editor()?.value).toBe('Text von A'))
    expect(screen.queryByText(SATZ)).toBeNull()
  })

  it('eine noch nicht gespeicherte Änderung an der vorigen Notiz wird gespeichert', async () => {
    await starteMitA()
    tippe('Text von A, ergänzt')
    kern.dateien.delete(B)
    oeffne(B)
    await screen.findByText(SATZ)
    await warte(700)
    expect(kern.geschrieben).toEqual([[A, 'Text von A, ergänzt']])
  })

  it.each([
    [{ type: 'created', path: B }],
    [{ type: 'moved', from: 'knowledge/alt.md', to: B }],
    [{ type: 'bulkChanged' }],
  ])('kommt die Datei wieder, erscheint ihr Text: %j', async (ereignis) => {
    await starteMitA()
    kern.dateien.delete(B)
    oeffne(B)
    await screen.findByText(SATZ)
    kern.dateien.set(B, 'wieder da')
    act(() => kern.hoerer.forEach((fn) => fn(ereignis)))
    await waitFor(() => expect(editor()?.value).toBe('wieder da'))
    tippe('und änderbar')
    await warte(700)
    expect(kern.geschrieben).toEqual([[B, 'und änderbar']])
  })
})

describe('Eine Notiz lädt noch', () => {
  it('Getipptes und Kopfdaten treffen weder die vorige noch die ladende Notiz', async () => {
    await starteMitA()
    let fertig: (r: { data: string }) => void = () => {}
    kern.lesen = (pfad) => (pfad === B ? new Promise((r) => { fertig = r }) : null)
    oeffne(B)
    await warte(50)
    tippe('zu früh')
    fireEvent.click(screen.getByRole('button', { name: 'Kopf ändern' }))
    await warte(700)
    expect(kern.geschrieben).toEqual([])
    await act(async () => fertig({ data: 'Text von B' }))
    expect(editor()?.value).toBe('Text von B')
    await warte(700)
    expect(kern.geschrieben).toEqual([])
  })

  it('eine Mitschrift ist schon vorher nur zum Lesen, eine andere Notiz danach wie gewohnt', async () => {
    kern.dateien.set(M, '---\nerzeugt_von: rowboat-mitschriften\n---\n# Probe')
    await starteMitA()
    let fertig: (r: { data: string }) => void = () => {}
    kern.lesen = (pfad) => (pfad === M ? new Promise((r) => { fertig = r }) : null)
    oeffne(M)
    await warte(50)
    expect(editor()?.readOnly).toBe(true)
    await act(async () => fertig({ data: kern.dateien.get(M)! }))
    await waitFor(() => expect(editor()?.value).toBe('# Probe'))
    expect(editor()?.readOnly).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Kopf ändern' }))
    await warte(100)
    expect(kern.geschrieben).toEqual([])
    oeffne(A)
    await waitFor(() => expect(editor()?.value).toBe('Text von A'))
    expect(editor()?.readOnly).toBe(false)
    tippe('neu')
    await warte(700)
    expect(kern.geschrieben).toEqual([[A, 'neu']])
  })
})
