import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Baut die echte App.tsx auf; nur Leisten, Editor und die Liste, aus der man Notizen öffnet, sind Attrappen.
const kern = vi.hoisted(() => {
  const k = {
    dateien: new Map<string, string>(),
    geschrieben: [] as Array<[string, string]>,
    /** So viele nächste Schreibversuche scheitern. */
    schreibfehler: 0,
    /** Hält einen Aufruf auf, bis das Versprechen erfüllt ist. */
    warteAuf: {} as Record<string, Promise<void> | undefined>,
    hoerer: new Set<(e: unknown) => void>(),
  }
  const antworten: Record<string, (a: { path: string; data: string; from: string; to: string }) => unknown> = {
    'workspace:readFile': (a) => {
      const data = k.dateien.get(a.path)
      if (data === undefined) throw new Error('ENOENT')
      return { data }
    },
    'workspace:writeFile': (a) => {
      if (k.schreibfehler > 0) { k.schreibfehler -= 1; throw new Error('EBUSY') }
      k.geschrieben.push([a.path, a.data])
      k.dateien.set(a.path, a.data)
      return {}
    },
    'workspace:rename': (a) => {
      const data = k.dateien.get(a.from)
      if (data === undefined) throw new Error('ENOENT')
      if (k.dateien.has(a.to)) throw new Error('Destination already exists')
      k.dateien.set(a.to, data)
      k.dateien.delete(a.from)
      return { ok: true }
    },
    'workspace:exists': (a) => ({ exists: k.dateien.has(a.path) }),
    'workspace:readdir': () => [],
  }
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string, a: { path: string; data: string; from: string; to: string }) => {
        const antwort = antworten[kanal]
        // Alles andere antwortet nie: diese Teile der App bleiben im Ladezustand.
        if (!antwort) return new Promise(() => {})
        const ergebnis = antwort(a)
        await k.warteAuf[kanal]
        return ergebnis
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
const U = 'knowledge/Notes/untitled.md'
const U1 = 'knowledge/Notes/untitled-1.md'
const TITEL = 'knowledge/Notes/Titel.md'
const WEG = 'knowledge/Notes/Weg.md'

vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/components/dock-sidebar', () => ({ DockSidebar: () => null, DOCK_GUTTER_PX: 0, LAST_SPACE_STORAGE_KEY: 'x' }))
vi.mock('@/components/sidebar-content', () => ({
  SidebarContentPanel: (p: { onOpenMeetings: () => void }) => <button onClick={p.onOpenMeetings}>Meetings</button>,
}))
vi.mock('@/components/meetings-view', () => ({
  MeetingsView: (p: { onOpenNote: (pfad: string) => void }) => (
    <>{[A, B, U, U1].map((pfad) => <button key={pfad} onClick={() => p.onOpenNote(pfad)}>{`öffne ${pfad}`}</button>)}</>
  ),
}))
vi.mock('@/components/markdown-editor', () => ({
  MarkdownEditor: (p: {
    content: string
    editable: boolean
    onChange: (text: string) => void
    onPrimaryHeadingCommit: () => void
    onFrontmatterChange: (kopf: string) => void
    wikiLinks: { onOpen: (pfad: string) => void }
  }) => (
    <>
      <textarea aria-label="Editor" value={p.content} readOnly={!p.editable} onChange={(e) => p.onChange(e.target.value)} />
      <button onClick={p.onPrimaryHeadingCommit}>Überschrift fertig</button>
      <button onClick={() => p.onFrontmatterChange('---\nneu: ja\n---')}>Kopf ändern</button>
      <button onClick={() => p.wikiLinks.onOpen('Notes/Weg.md')}>Verweis auf Weg</button>
    </>
  ),
}))
import { ThemeProvider } from '@/contexts/theme-context'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  kern.dateien = new Map([[A, 'Text von A'], [B, 'Text von B']])
  kern.geschrieben = []
  kern.schreibfehler = 0
  kern.warteAuf = {}
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const warte = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const editor = () => screen.queryByLabelText<HTMLTextAreaElement>('Editor')
const zeigt = (text: string) => waitFor(() => expect(editor()?.value).toBe(text))
const tippe = (text: string) => fireEvent.change(editor()!, { target: { value: text } })
const klicke = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
/** Öffnet eine Notiz; die Liste bleibt danach eingehängt, ihre Knöpfe wechseln direkt von Notiz zu Notiz. */
const oeffne = (pfad: string) => fireEvent.click(screen.getByRole('button', { name: `öffne ${pfad}`, hidden: true }))
const starteMit = async (pfad: string) => {
  render(<ThemeProvider><App /></ThemeProvider>)
  klicke('Meetings')
  await screen.findByRole('button', { name: `öffne ${pfad}` })
  oeffne(pfad)
  await zeigt(kern.dateien.get(pfad)!.replace(/^---\n[\s\S]*?\n---\n/, ''))
}
const halteAuf = (kanal: string) => {
  let weiter: () => void = () => {}
  kern.warteAuf[kanal] = new Promise<void>((r) => { weiter = r })
  return () => act(async () => { kern.warteAuf[kanal] = undefined; weiter() })
}

describe('Notiz gleich nach dem Tippen verlassen', () => {
  it('eine andere Notiz öffnen speichert die verlassene, genau einmal und samt Kopfdaten', async () => {
    kern.dateien.set(A, '---\nart: x\n---\nText von A')
    await starteMit(A)
    tippe('Text von A, ergänzt')
    oeffne(B)
    await zeigt('Text von B')
    await warte(800)
    expect(kern.geschrieben).toEqual([[A, '---\nart: x\n---\nText von A, ergänzt']])
  })

  it('auch der Wechsel in einen anderen Bereich speichert sie', async () => {
    await starteMit(A)
    tippe('Text von A, ergänzt')
    klicke('Meetings')
    await warte(800)
    expect(kern.geschrieben).toEqual([[A, 'Text von A, ergänzt']])
  })

  it('ohne Änderung schreibt der Wechsel nichts', async () => {
    await starteMit(A)
    oeffne(B)
    await zeigt('Text von B')
    await warte(800)
    expect(kern.geschrieben).toEqual([])
  })

  it('eine inzwischen gelöschte Notiz legt der Wechsel nicht neu an', async () => {
    await starteMit(A)
    tippe('Text von A, ergänzt')
    kern.dateien.delete(A)
    oeffne(B)
    await zeigt('Text von B')
    await warte(800)
    expect(kern.geschrieben).toEqual([])
  })
})

describe('Automatisches Umbenennen von „untitled“', () => {
  beforeEach(() => { kern.dateien.set(U, '# untitled\n') })
  const betitle = (text: string) => { tippe(text); klicke('Überschrift fertig') }

  it('trifft beim Wechsel nur die verlassene Notiz: Getipptes in der nächsten bleibt dort', async () => {
    await starteMit(U)
    const weiter = halteAuf('workspace:rename')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.has(TITEL)).toBe(true))
    oeffne(B)
    await zeigt('Text von B')
    await weiter()
    tippe('Text von B, ergänzt')
    await warte(800)
    expect(Object.fromEntries(kern.dateien)).toEqual({ [A]: 'Text von A', [B]: 'Text von B, ergänzt', [TITEL]: '# Titel' })
  })

  it('während es läuft Getipptes landet unter dem neuen Namen, auch wenn man dann wechselt', async () => {
    await starteMit(U)
    const weiter = halteAuf('workspace:rename')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.has(TITEL)).toBe(true))
    tippe('# Titel\n\nmehr')
    oeffne(B)
    await zeigt('Text von B')
    await weiter()
    await warte(800)
    expect(Object.fromEntries(kern.dateien)).toEqual({ [A]: 'Text von A', [B]: 'Text von B', [TITEL]: '# Titel\n\nmehr' })
  })

  it('während es lange läuft Getipptes legt die alte Notiz nicht neu an', async () => {
    await starteMit(U)
    const weiter = halteAuf('workspace:rename')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.has(TITEL)).toBe(true))
    tippe('# Titel\n\nmehr')
    await warte(800)
    await weiter()
    await warte(800)
    expect(editor()?.value).toBe('# Titel\n\nmehr')
    expect(Object.fromEntries(kern.dateien)).toEqual({ [A]: 'Text von A', [B]: 'Text von B', [TITEL]: '# Titel\n\nmehr' })
  })

  it('beim letzten Speichern Getipptes geht nicht verloren', async () => {
    await starteMit(U)
    const weiter = halteAuf('workspace:writeFile')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.get(TITEL)).toBe('# Titel'))
    tippe('# Titel\n\nmehr')
    await weiter()
    await warte(800)
    expect(editor()?.value).toBe('# Titel\n\nmehr')
    expect(kern.dateien.get(TITEL)).toBe('# Titel\n\nmehr')
    expect(kern.dateien.has(U)).toBe(false)
  })

  it('scheitert danach das Schreiben, holt das Speichern beim Wechsel es nach', async () => {
    await starteMit(U)
    const weiter = halteAuf('workspace:rename')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.has(TITEL)).toBe(true))
    oeffne(B)
    await zeigt('Text von B')
    kern.schreibfehler = 1
    await weiter()
    await warte(800)
    expect(Object.fromEntries(kern.dateien)).toEqual({ [A]: 'Text von A', [B]: 'Text von B', [TITEL]: '# Titel' })
  })

  it('zwei Notizen mit derselben Überschrift bekommen zwei Namen', async () => {
    kern.dateien.set(U1, '# untitled-1\n')
    await starteMit(U)
    const weiter = halteAuf('workspace:rename')
    betitle('# Titel')
    await waitFor(() => expect(kern.dateien.has(TITEL)).toBe(true))
    oeffne(U1)
    await zeigt('# untitled-1\n')
    betitle('# Titel\n\nzweite')
    await warte(800)
    await weiter()
    await warte(800)
    expect(Object.fromEntries(kern.dateien)).toEqual({
      [A]: 'Text von A', [B]: 'Text von B', [TITEL]: '# Titel', 'knowledge/Notes/Titel-1.md': '# Titel\n\nzweite',
    })
  })
})

describe('Verweis auf eine gelöschte Notiz', () => {
  it('legt sie nicht leer neu an, sondern sagt es und bietet das Anlegen an', async () => {
    await starteMit(A)
    klicke('Verweis auf Weg')
    expect(await screen.findByText('Diese Notiz gibt es nicht.')).toBeTruthy()
    expect(kern.dateien.has(WEG)).toBe(false)
    expect(editor()?.value).toBe('Text von A')
    klicke('Neu anlegen')
    await zeigt('# Weg\n\n')
    expect(kern.geschrieben).toEqual([[WEG, '# Weg\n\n']])
  })

  it('gibt es sie, öffnet er sie wie gewohnt', async () => {
    kern.dateien.set(WEG, 'noch da')
    await starteMit(A)
    klicke('Verweis auf Weg')
    await zeigt('noch da')
    expect(kern.geschrieben).toEqual([])
  })
})

describe('Kopfdaten einer erzeugten Seite', () => {
  it.each(['doku-loop', 'selbstbild'])('bleiben gesperrt, bis der Mensch die Seite freigibt: %s', async (erzeuger) => {
    kern.dateien.set(A, `---\nerzeugt_von: ${erzeuger}\n---\nText von A`)
    await starteMit(A)
    klicke('Kopf ändern')
    await warte(100)
    expect(kern.geschrieben).toEqual([])
    klicke('Trotzdem bearbeiten')
    klicke('Kopf ändern')
    await warte(100)
    expect(kern.geschrieben).toEqual([[A, '---\nneu: ja\n---\nText von A']])
  })
})
