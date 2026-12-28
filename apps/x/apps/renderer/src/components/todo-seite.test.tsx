import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => {
  Object.assign(window, { ipc: { invoke: () => Promise.resolve(null), on: () => () => {}, send: () => {} } })
  return { an: true }
})
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get FREIGABEN_ENABLED() { return schalter.an },
}))
vi.mock('@/hooks/use-models', () => ({ useModels: () => ({ isRowboatConnected: false, defaultModel: null, defaultEffort: null, refresh: vi.fn() }) }))
vi.mock('@/components/model-selector', () => ({ ModelSelector: () => null }))
vi.mock('@/hooks/use-spaces-mention-targets', () => ({ useSpacesMentionTargets: () => ({ spaces: [], members: [], boards: [] }) }))
vi.mock('@/hooks/use-quick-ask-shortcut', () => ({ useQuickAskShortcut: () => ({ accelerator: 'Alt+Space', registered: true, isDefault: true }) }))
import { ChatInputWithMentions } from './chat-input-with-mentions'
import { KeepAliveSection } from './keep-alive-section'
import { TodoSeite } from './todo-seite'
import { TooltipProvider } from './ui/tooltip'

const FLAECHE = { x: 272, y: 120, width: 900, height: 600 }
const EINTRAG = { kennung: 'entwurf-a', art: 'WhatsApp', titel: 'Probe', seit: null, gescheitert: false }
let calls: Array<[string, unknown]> = []
let standHoerer = new Set<(e: { stand: string }) => void>()
let eintraege = [EINTRAG]
let lageAntwort: () => Promise<unknown> = async () => ({ ok: true })

const invoke = async (kanal: string, a: unknown) => {
  calls.push([kanal, a])
  if (kanal === 'freigaben:liste') return { stand: 'da', eintraege, gesamt: eintraege.length, unvollstaendig: false }
  if (kanal === 'freigaben:lage') return lageAntwort()
  if (kanal === 'todo:get') return { list: { blocks: [] }, running: [], sessions: {}, suggestions: [] }
  if (kanal === 'todo:listArchived') return { items: [] }
  if (kanal === 'todo:getPlanner') return { slug: null, active: false, frequency: 'morning' }
  if (kanal === 'sessions:list') return { sessions: [] }
  if (kanal === 'home:threads') return { threads: [] }
  if (kanal === 'codeMode:getConfig') return { enabled: false }
  if (kanal === 'workspace:readFile') return { data: '{}' }
  return { success: true }
}

beforeEach(() => {
  schalter.an = true
  calls = []
  standHoerer = new Set()
  eintraege = [EINTRAG]
  lageAntwort = async () => ({ ok: true })
  localStorage.clear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.isConnected && this.dataset.testid === 'freigabe-flaeche' ? new DOMRect(272, 120, 900, 600) : new DOMRect()
  })
  Object.assign(window, {
    ipc: {
      invoke,
      on: (kanal: string, fn: (e: { stand: string }) => void) => {
        if (kanal === 'freigaben:stand') standHoerer.add(fn)
        return () => { standHoerer.delete(fn) }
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

const onFocusComposer = vi.fn()
const seite = (mehr: { composer?: ReactNode; todosRufe?: number } = {}) => (
  <TooltipProvider>
    <TodoSeite onOpenNote={vi.fn()} onOpenInChat={vi.fn()} onFocusComposer={onFocusComposer} composeTarget={{ kind: 'todo' }} {...mehr} />
  </TooltipProvider>
)
const zeile = () => screen.findByRole('button', { name: /WhatsApp · Probe/ })
const oeffnen = async () => { fireEvent.click(await zeile()); await screen.findByTestId('freigabe-flaeche') }
const freigabeCalls = () => calls.filter(([c]) => c.startsWith('freigaben:'))
const melde = (stand: string) => act(() => standHoerer.forEach((fn) => fn({ stand })))

describe('TodoSeite', () => {
  it('ohne Schalter ist sie die Todo-Seite wie bisher und fragt nichts', async () => {
    schalter.an = false
    render(seite())
    await screen.findByText('Tasks')
    expect(freigabeCalls()).toEqual([])
    expect(screen.queryByText(/Wartet auf deine Freigabe/)).toBeNull()
  })

  it('zeigt die Freigaben über „Tasks"', async () => {
    render(seite())
    const freigabe = await zeile()
    expect(freigabe.compareDocumentPosition(screen.getByText('Tasks')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('ein Klick ersetzt die Seite durch das Blatt und meldet Kennung und Fläche', async () => {
    render(seite())
    await oeffnen()
    expect(screen.queryByRole('heading', { name: 'Todos' })).toBeNull()
    expect(screen.getByRole('button', { name: '‹ Todos' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Freigaben werden geladen …')
    await waitFor(() => expect(freigabeCalls().at(-1)).toEqual(['freigaben:lage', { kennung: 'entwurf-a', lage: 'sichtbar', flaeche: FLAECHE }]))
    melde('da')
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'In Sales öffnen' }))
    expect(freigabeCalls().at(-1)).toEqual(['freigaben:aktion', { aktion: 'in-sales' }])
    melde('nicht-erreichbar')
    expect(screen.getByRole('status').textContent)
      .toBe('Sales ist nicht erreichbar. Hast du gerade etwas entschieden? Dann sieh unter „Todos“ nach, ob es noch wartet, bevor du es noch einmal tust.')
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(freigabeCalls().at(-1)).toEqual(['freigaben:aktion', { aktion: 'erneut' }])
  })

  it('zurück: erst „weg", dann die frisch geholte Liste, ohne das Erledigte', async () => {
    render(seite())
    await oeffnen()
    // Immer hört nur einer zu: das Blatt, solange es offen ist, sonst die Liste.
    const [blattHoerer, ...weitere] = standHoerer
    expect(weitere).toEqual([])
    calls = []
    eintraege = [{ ...EINTRAG, kennung: 'entwurf-b', titel: 'Zweite' }]
    fireEvent.click(screen.getByRole('button', { name: '‹ Todos' }))
    expect(screen.queryByText(/WhatsApp · Probe/)).toBeNull()
    await screen.findByRole('button', { name: /WhatsApp · Zweite/ })
    // Auch eine späte Lage (nächste Bilder) darf nach „weg" nicht mehr kommen.
    await act(() => new Promise<void>((fertig) => setTimeout(fertig, 60)))
    expect(freigabeCalls()).toEqual([['freigaben:lage', { kennung: 'entwurf-a', lage: 'weg' }], ['freigaben:liste', null]])
    expect(screen.getByRole('heading', { name: 'Todos' })).toBeTruthy()
    expect(standHoerer.size).toBe(1)
    expect(standHoerer.has(blattHoerer)).toBe(false)
  })

  it('aufgeklappt bleibt aufgeklappt, wenn man aus einem Blatt zurückkommt', async () => {
    eintraege = Array.from({ length: 8 }, (_, i) => ({ ...EINTRAG, kennung: `e${i}`, titel: `Eintrag ${i}` }))
    const zeilen = () => screen.queryAllByRole('button', { name: /Eintrag/ }).length
    render(seite())
    fireEvent.click(await screen.findByRole('button', { name: '3 weitere zeigen' }))
    fireEvent.click(screen.getByRole('button', { name: /Eintrag 7/ }))
    await screen.findByTestId('freigabe-flaeche')
    fireEvent.click(screen.getByRole('button', { name: '‹ Todos' }))
    await waitFor(() => expect(zeilen()).toBe(8))
    expect(screen.getByRole('button', { name: 'Weniger zeigen' })).toBeTruthy()
  })

  it('kennt die App die Freigabe nicht mehr, steht das da und nicht „nicht erreichbar"', async () => {
    lageAntwort = async () => ({ ok: false })
    render(seite())
    await oeffnen()
    await waitFor(() => expect(screen.getByRole('status').textContent)
      .toBe('Diese Freigabe ist hier nicht mehr abrufbar. Unter „Todos“ steht die aktuelle Liste.'))
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
  })

  it('Markenwechsel bei offenem Blatt: der Satz dazu bleibt stehen, auch wenn die App weitere Lagen ablehnt', async () => {
    render(seite())
    await oeffnen()
    melde('da')
    lageAntwort = async () => ({ ok: false })
    melde('laedt')
    melde('andere-marke')
    const satz = 'Diese Freigabe gehört zu einer anderen Marke. Unter „Todos“ steht die aktuelle Liste.'
    expect(screen.getByRole('status').textContent).toBe(satz)
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
    // Etwas legt sich darüber: neue Lage, die App kennt die Freigabe nicht mehr.
    calls = []
    const dialog = document.createElement('div')
    dialog.dataset.slot = 'dialog-content'
    dialog.dataset.state = 'open'
    dialog.getBoundingClientRect = () => new DOMRect(400, 200, 300, 200)
    document.body.append(dialog)
    await waitFor(() => expect(freigabeCalls()).toEqual([['freigaben:lage', { kennung: 'entwurf-a', lage: 'verdeckt' }]]))
    await act(() => new Promise<void>((fertig) => setTimeout(fertig, 0)))
    dialog.remove()
    expect(screen.getByRole('status').textContent).toBe(satz)
  })

  it('solange das Blatt offen ist, holt die Liste nichts und die Tastenkürzel der Todo-Seite ruhen', async () => {
    render(seite())
    await zeile()
    fireEvent.keyDown(document.body, { key: 'c' })
    expect(onFocusComposer).toHaveBeenCalledTimes(1)
    await oeffnen()
    calls = []
    fireEvent.keyDown(document.body, { key: 'c' })
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(onFocusComposer).toHaveBeenCalledTimes(1)
    expect(calls.filter(([c]) => c === 'freigaben:liste')).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: '‹ Todos' }))
    await zeile()
    fireEvent.keyDown(document.body, { key: 'c' })
    expect(onFocusComposer).toHaveBeenCalledTimes(2)
  })

  it('der Text im Eingabebereich steht nach dem Zurück noch da', async () => {
    const composer = (
      <ChatInputWithMentions knowledgeFiles={[]} recentFiles={[]} visibleFiles={[]} onSubmit={vi.fn()} isProcessing={false} placeholder="Eingabe" />
    )
    render(seite({ composer }))
    await zeile()
    fireEvent.change(screen.getByPlaceholderText('Eingabe'), { target: { value: 'halb getippt' } })
    await oeffnen()
    fireEvent.click(screen.getByRole('button', { name: '‹ Todos' }))
    await zeile()
    expect((screen.getByPlaceholderText('Eingabe') as HTMLTextAreaElement).value).toBe('halb getippt')
  })

  it('wechselt Rowboat den Bereich, schließt das Blatt, und beim Zurückkommen steht die Liste da', async () => {
    const bereich = (vorn: boolean) => <KeepAliveSection visible={vorn}>{seite()}</KeepAliveSection>
    const { rerender } = render(bereich(true))
    await oeffnen()
    rerender(bereich(false))
    await waitFor(() => expect(freigabeCalls().at(-1)).toEqual(['freigaben:lage', { kennung: 'entwurf-a', lage: 'weg' }]))
    calls = []
    rerender(bereich(true))
    await zeile()
    expect(screen.queryByTestId('freigabe-flaeche')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Todos' })).toBeTruthy()
    // Das Blatt blitzt auch nicht kurz auf.
    expect(freigabeCalls()).toEqual([['freigaben:liste', null]])
  })

  it('ein Aufruf von „Todos" führt vom Blatt zur Liste; danach öffnet eine Zeile wieder', async () => {
    const { rerender } = render(seite({ todosRufe: 0 }))
    await oeffnen()
    calls = []
    rerender(seite({ todosRufe: 1 }))
    await zeile()
    expect(screen.queryByTestId('freigabe-flaeche')).toBeNull()
    expect(freigabeCalls()).toEqual([['freigaben:lage', { kennung: 'entwurf-a', lage: 'weg' }], ['freigaben:liste', null]])
    await oeffnen()
  })

  it('steht die Liste schon da, ändert ein Aufruf von „Todos" nichts', async () => {
    const { rerender } = render(seite({ todosRufe: 0 }))
    await zeile()
    calls = []
    rerender(seite({ todosRufe: 1 }))
    await act(() => new Promise<void>((fertig) => setTimeout(fertig, 30)))
    expect(calls).toEqual([])
  })
})
