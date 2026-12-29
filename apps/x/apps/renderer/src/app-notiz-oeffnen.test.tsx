import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Editor } from '@tiptap/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Die echte App.tsx mit dem echten Editor: Er schreibt eine Notiz in seiner Schreibweise neu,
// sobald er eine Änderung meldet. Ohne Eingabe darf er das nie tun.
const kern = vi.hoisted(() => {
  const k = {
    dateien: new Map<string, string>(),
    geschrieben: [] as Array<[string, string]>,
    hoerer: new Set<(e: unknown) => void>(),
  }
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
vi.setConfig({ testTimeout: 30_000 })

const A = 'knowledge/Notes/A.md'
const B = 'knowledge/Notes/B.md'
const M = 'knowledge/Mitschriften/Kurse/2026-12-28 Probe.md'
const NEU = 'knowledge/Mitschriften/Kundentermine/2026-12-28 Probe.md'
const C = 'knowledge/Notes/C.md'

vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/components/dock-sidebar', () => ({ DockSidebar: () => null, DOCK_GUTTER_PX: 0, LAST_SPACE_STORAGE_KEY: 'x' }))
vi.mock('@/components/sidebar-content', () => ({
  SidebarContentPanel: (p: { onOpenMeetings: () => void }) => <button onClick={p.onOpenMeetings}>Meetings</button>,
}))
vi.mock('@/components/meetings-view', () => ({
  MeetingsView: (p: { onOpenNote: (pfad: string) => void }) => (
    <>{[A, B, C, M, NEU].map((pfad) => <button key={pfad} onClick={() => p.onOpenNote(pfad)}>{`öffne ${pfad}`}</button>)}</>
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

const SATZ = /^Diese Notiz ließ sich nicht öffnen\./
const melde = (ereignis: unknown) => act(async () => kern.hoerer.forEach((fn) => fn(ereignis)))
const loesche = async (pfad: string) => {
  kern.dateien.delete(pfad)
  await melde({ type: 'deleted', path: pfad, kind: 'file' })
}
const pfeil = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const steht = (text: string) => waitFor(() => expect(flaeche()?.textContent).toContain(text))
const tippe = (text: string) => act(() => { flaeche()!.editor.commands.insertContentAt(1, text) })
const nichtDa = async () => {
  expect(await screen.findByText(SATZ)).toBeTruthy()
  expect(flaeche()).toBeNull()
  await warte(700)
  expect(kern.geschrieben).toEqual([])
}
const MITSCHRIFT = '---\nerzeugt_von: rowboat-mitschriften\ntitel: "Probe"\n---\n# Probe\n\nVertraulich\n'

describe('Notiz außen gelöscht oder verschoben', () => {
  beforeEach(() => {
    kern.dateien = new Map([[A, 'Vertraulich\n'], [B, 'Zweite\n'], [M, MITSCHRIFT]])
  })

  it.each([[A], [M]])('offen gelöscht: weder Pfeile noch ein alter Verweis zeigen den Text wieder: %s', async (pfad) => {
    await starte()
    for (const [p, text] of [[pfad, 'Vertraulich'], [B, 'Zweite'], [pfad, 'Vertraulich'], [B, 'Zweite']]) {
      oeffne(p)
      await steht(text)
    }
    pfeil('Go back')
    await steht('Vertraulich')
    await loesche(pfad)
    expect(flaeche()).toBeNull()
    pfeil('Go forward')
    await steht('Zweite')
    pfeil('Go back')
    pfeil('Go back')
    await steht('Zweite')
    pfeil('Go back')
    await nichtDa()
    oeffne(B)
    await steht('Zweite')
    oeffne(pfad)
    await nichtDa()
  })

  it('auch, wenn nur ihr Ordner als gelöscht gemeldet wird', async () => {
    await starte()
    oeffne(M)
    await steht('Vertraulich')
    kern.dateien.delete(M)
    await melde({ type: 'deleted', path: 'knowledge/Mitschriften/Kurse', kind: 'dir' })
    oeffne(M)
    await nichtDa()
  })

  it.each([
    ['die Notiz', M, NEU, { type: 'moved', from: M, to: NEU }],
    ['ihr Ordner', M, NEU, { type: 'moved', from: 'knowledge/Mitschriften/Kurse', to: 'knowledge/Mitschriften/Kundentermine' }],
    ['eine gewöhnliche', A, C, { type: 'moved', from: A, to: C }],
  ])('verschoben: sie bleibt unter dem neuen Pfad offen, der alte ist leer: %s', async (_, von, nach, ereignis) => {
    await starte()
    oeffne(von)
    await steht('Vertraulich')
    kern.dateien.set(nach, kern.dateien.get(von)!)
    kern.dateien.delete(von)
    await melde(ereignis)
    await waitFor(() => expect(document.querySelector('[data-file-tab-panel]')?.getAttribute('data-file-tab-panel')).toBe(nach))
    await steht('Vertraulich')
    oeffne(von)
    await nichtDa()
  })

  it('verschoben, vom Kern als gelöscht und angelegt gemeldet: die neue bleibt offen', async () => {
    await starte()
    oeffne(M)
    await steht('Vertraulich')
    kern.dateien.set(NEU, MITSCHRIFT)
    kern.dateien.delete(M)
    oeffne(NEU)
    await steht('Vertraulich')
    await melde({ type: 'deleted', path: M, kind: 'file' })
    await melde({ type: 'created', path: NEU, kind: 'file' })
    await steht('Vertraulich')
    oeffne(M)
    await nichtDa()
  })

  it('beim Tippen gelöscht: der ungespeicherte Text ist beim Zurückkommen da und wird gespeichert', async () => {
    kern.dateien.set(A, '---\nart: x\n---\nVertraulich\n')
    await starte()
    oeffne(A)
    await zeigt('Vertraulich')
    tippe('neu ')
    await loesche(A)
    await warte(700)
    expect(kern.geschrieben).toEqual([])
    oeffne(A)
    await zeigt('neu Vertraulich')
    await warte(700)
    expect(kern.geschrieben).toEqual([[A, '---\nart: x\n---\nneu Vertraulich']])
  })

  it('beim Tippen verschoben: der ungespeicherte Text kommt an den neuen Pfad, der alte entsteht nicht neu', async () => {
    kern.dateien.set(A, '---\nart: x\n---\nVertraulich\n')
    await starte()
    oeffne(A)
    await zeigt('Vertraulich')
    tippe('neu ')
    kern.dateien.set(C, kern.dateien.get(A)!)
    kern.dateien.delete(A)
    await melde({ type: 'moved', from: A, to: C })
    await zeigt('neu Vertraulich')
    await warte(700)
    expect(kern.geschrieben).toEqual([[C, '---\nart: x\n---\nneu Vertraulich']])
  })

  it('gelöscht und gleich neu geschrieben: beim Öffnen steht der neue Text da, auch wenn sie dazwischen gefehlt hat', async () => {
    await starte()
    oeffne(A)
    await steht('Vertraulich')
    await loesche(A)
    oeffne(A)
    await nichtDa()
    kern.dateien.set(A, 'Fassung zwei\n')
    await melde({ type: 'created', path: A, kind: 'file' })
    await zeigt('Fassung zwei')
    await loesche(A)
    kern.dateien.set(A, 'Fassung drei\n')
    await melde({ type: 'created', path: A, kind: 'file' })
    oeffne(A)
    await zeigt('Fassung drei')
    tippe('neu ')
    await warte(700)
    expect(kern.geschrieben).toEqual([[A, 'neu Fassung drei']])
  })

  it('Meldung verpasst: eine Mitschrift wird beim Öffnen nachgelesen und zeigt nie den alten Text', async () => {
    await starte()
    oeffne(M)
    await steht('Vertraulich')
    kern.dateien.set(M, MITSCHRIFT.replace('Vertraulich', 'Berichtigt'))
    oeffne(B)
    await steht('Zweite')
    oeffne(M)
    expect(document.body.textContent).not.toContain('Vertraulich')
    await steht('Berichtigt')
    fireEvent.click(screen.getByRole('button', { name: 'Meetings' }))
    kern.dateien.delete(M)
    oeffne(M)
    expect(document.body.textContent).not.toContain('Berichtigt')
    await nichtDa()
  })

  it('Meldung verpasst: eine andere Notiz kommt wie bisher aus dem Zwischenspeicher', async () => {
    await starte()
    oeffne(A)
    await steht('Vertraulich')
    kern.dateien.delete(A)
    oeffne(B)
    await steht('Zweite')
    oeffne(A)
    await steht('Vertraulich')
    await warte(700)
    expect(kern.geschrieben).toEqual([])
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
