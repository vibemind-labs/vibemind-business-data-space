import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Editor } from '@tiptap/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Die echte App.tsx mit dem echten Editor: Er schreibt eine Notiz in seiner Schreibweise neu,
// sobald er eine Änderung meldet. Ohne Eingabe darf er das nie tun.
const kern = vi.hoisted(() => {
  const k = { dateien: new Map<string, string>(), geschrieben: [] as Array<[string, string]> }
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { path: string; data: string }) => {
        if (kanal === 'workspace:readFile') {
          const data = k.dateien.get(a.path)
          if (data === undefined) throw new Error('ENOENT')
          // Wie von der Platte: Der Editor steht vor dem Text da.
          await new Promise((r) => setTimeout(r, 20))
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
      on: () => () => {},
      send: () => {},
    },
  })
  return k
})
vi.setConfig({ testTimeout: 30_000 })

const A = 'knowledge/Notes/A.md'
const B = 'knowledge/Notes/B.md'

vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/components/dock-sidebar', () => ({ DockSidebar: () => null, DOCK_GUTTER_PX: 0, LAST_SPACE_STORAGE_KEY: 'x' }))
vi.mock('@/components/sidebar-content', () => ({
  SidebarContentPanel: (p: { onOpenMeetings: () => void }) => <button onClick={p.onOpenMeetings}>Meetings</button>,
}))
vi.mock('@/components/meetings-view', () => ({
  MeetingsView: (p: { onOpenNote: (pfad: string) => void }) => (
    <>{[A, B].map((pfad) => <button key={pfad} onClick={() => p.onOpenNote(pfad)}>{`öffne ${pfad}`}</button>)}</>
  ),
}))
import { MarkdownEditor } from '@/components/markdown-editor'
import { ThemeProvider } from '@/contexts/theme-context'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  kern.geschrieben = []
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  // jsdom misst nicht, ProseMirror fragt danach.
  Object.assign(document, { elementFromPoint: () => null })
  Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => new DOMRect() })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const warte = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const flaeche = () => document.querySelector<HTMLElement & { editor: Editor }>('.ProseMirror')
const zeigt = (text: string) => waitFor(() => {
  expect(flaeche()?.textContent).toContain(text)
  expect(flaeche()?.getAttribute('contenteditable')).toBe('true')
})
const oeffne = (pfad: string) => fireEvent.click(screen.getByRole('button', { name: `öffne ${pfad}`, hidden: true }))
const starte = async () => {
  render(<ThemeProvider><App /></ThemeProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Meetings' }))
  await screen.findByRole('button', { name: `öffne ${A}` })
}

// Alles hier schreibt der Editor beim Speichern anders, als es dasteht.
const LISTE = '---\nerzeugt_von: rowboat-geschaeftsdaten\n---\n# Titel\n\n* eins\n* zwei\n\n__fett__ und *kursiv*\n\n- [ ] offen\n- [x] fertig\n'
const BLOECKE = [
  '# Blöcke', '[Film](https://example.com/film.mp4)', '![Bild](bild.png)', '[[Notiz]] und https://example.com',
  '| a | b |\n|---|---|\n| 1 | 2 |', '> Zitat', '```task\n{"instruction":"Probe"}\n```', '```mermaid\ngraph TD; a-->b\n```', '```js\nx\n```', '***',
].join('\n\n') + '\n\n\n'

describe('Notiz öffnen, ohne etwas einzugeben', () => {
  it.each([['Liste und Kopf', LISTE, 'fett'], ['Blöcke', BLOECKE, 'Zitat']])('schreibt nichts, auch nicht beim Zurückkommen: %s', async (_, text, stelle) => {
    kern.dateien = new Map([[A, text], [B, 'Zweite\n\n* Punkt\n']])
    await starte()
    oeffne(A)
    await zeigt(stelle)
    await warte(1000)
    expect(kern.geschrieben).toEqual([])
    oeffne(B)
    await zeigt('Zweite')
    await warte(1000)
    expect(kern.geschrieben).toEqual([])
    oeffne(A)
    await zeigt(stelle)
    await warte(1000)
    expect(kern.geschrieben).toEqual([])
  })

  it('„Trotzdem bearbeiten“ gibt frei, schreibt aber erst nach einer Eingabe', async () => {
    kern.dateien = new Map([[A, '---\nerzeugt_von: selbstbild\n---\n# Seite\n\n* eins\n']])
    await starte()
    oeffne(A)
    await waitFor(() => expect(flaeche()?.textContent).toContain('eins'))
    await warte(1000)
    expect(flaeche()?.getAttribute('contenteditable')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Trotzdem bearbeiten' }))
    await zeigt('eins')
    await warte(1000)
    expect(kern.geschrieben).toEqual([])
    act(() => { flaeche()!.editor.commands.insertContentAt(1, 'Neue ') })
    await warte(1000)
    expect(kern.geschrieben).toEqual([[A, '---\nerzeugt_von: selbstbild\n---\n# Neue Seite\n\n- eins\n']])
  })

  it('Getipptes wird weiter gespeichert, auch nach dem Zurückkommen', async () => {
    kern.dateien = new Map([[A, 'Erste\n'], [B, 'Zweite\n']])
    await starte()
    oeffne(A)
    await zeigt('Erste')
    act(() => { flaeche()!.editor.commands.insertContentAt(1, 'neu ') })
    await warte(1000)
    expect(kern.geschrieben).toEqual([[A, 'neu Erste']])
    oeffne(B)
    await zeigt('Zweite')
    oeffne(A)
    await zeigt('neu Erste')
    act(() => { flaeche()!.editor.commands.insertContentAt(1, 'ganz ') })
    await warte(1000)
    expect(kern.geschrieben).toEqual([[A, 'neu Erste'], [A, 'ganz neu Erste']])
  })
})

it('Sperren und Entsperren meldet keine Änderung, der Platzhalter folgt trotzdem', async () => {
  const onChange = vi.fn()
  const editor = (content: string, editable: boolean) => (
    <MarkdownEditor content={content} onChange={onChange} editable={editable} placeholder="Schreib etwas" notePath={A} />
  )
  const platzhalter = () => document.querySelector('[data-placeholder="Schreib etwas"]')
  const { rerender } = render(editor('', false))
  await waitFor(() => expect(flaeche()?.getAttribute('contenteditable')).toBe('false'))
  expect(platzhalter()).toBeNull()
  rerender(editor('', true))
  await waitFor(() => expect(flaeche()?.getAttribute('contenteditable')).toBe('true'))
  expect(platzhalter()).toBeTruthy()
  rerender(editor('* eins', false))
  await waitFor(() => expect(flaeche()?.getAttribute('contenteditable')).toBe('false'))
  rerender(editor('* eins', true))
  await waitFor(() => expect(flaeche()?.getAttribute('contenteditable')).toBe('true'))
  expect(onChange).not.toHaveBeenCalled()
})
