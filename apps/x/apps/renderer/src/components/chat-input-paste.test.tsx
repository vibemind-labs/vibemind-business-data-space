import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ChatInputWithMentions, type ChatInputWithMentionsProps } from './chat-input-with-mentions'
import { TooltipProvider } from './ui/tooltip'

const toastMock = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))
vi.mock('@/hooks/use-models', () => ({ useModels: () => ({ isRowboatConnected: false, defaultModel: null, defaultEffort: null, refresh: vi.fn() }) }))
vi.mock('@/components/model-selector', () => ({ ModelSelector: () => null }))
vi.mock('@/hooks/use-spaces-mention-targets', () => ({ useSpacesMentionTargets: () => ({ spaces: [], members: [], boards: [] }) }))
vi.mock('@/hooks/use-quick-ask-shortcut', () => ({ useQuickAskShortcut: () => ({ accelerator: 'Alt+Space', registered: true, isDefault: true }) }))

let writeFails = false
const invoke = vi.fn<(channel: string, args?: unknown) => Promise<unknown>>(async (channel) => {
  if (channel === 'codeMode:getConfig') return { enabled: false }
  if (channel === 'workspace:readFile') return { data: '{}' }
  if (channel === 'shell:readFileBase64') return { data: 'JVBERg==', mimeType: 'application/pdf', size: 4 }
  if (channel === 'workspace:writeFile' && writeFails) throw new Error('disk full')
  return { success: true }
})

// jsdom may lack Blob#arrayBuffer; the product code relies on it (Electron has it).
if (typeof Blob.prototype.arrayBuffer !== 'function') {
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    configurable: true,
    value(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as ArrayBuffer)
        reader.onerror = () => reject(reader.error)
        reader.readAsArrayBuffer(this)
      })
    },
  })
}

beforeEach(() => {
  localStorage.clear()
  writeFails = false
  vi.stubGlobal('PointerEvent', MouseEvent)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
  Object.assign(window, { ipc: { invoke, on: vi.fn(() => () => {}) } })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window, 'electronUtils')
})

const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3, 250, 251])
const PASTED_PATH = /^uploads\/[a-z0-9]{12}\/pasted-\d{8}-\d{6}\.png$/

function pngFile(name = 'image.png') {
  return new File([PNG_BYTES], name, { type: 'image/png' })
}

function clipboard({ text = '', files = [] }: { text?: string; files?: File[] }) {
  const items = [
    ...(text ? [{ kind: 'string', type: 'text/plain', getAsFile: () => null }] : []),
    ...files.map((file) => ({ kind: 'file', type: file.type, getAsFile: () => file })),
  ]
  return {
    items,
    files,
    types: [...(text ? ['text/plain'] : []), ...(files.length ? ['Files'] : [])],
    getData: (type: string) => (type === 'text/plain' ? text : ''),
  }
}

function paste(target: EventTarget, data: ReturnType<typeof clipboard>) {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: data })
  target.dispatchEvent(event)
  return event
}

function renderInput(props: { isActive?: boolean; extra?: React.ReactNode } = {}) {
  const onSubmit = vi.fn<ChatInputWithMentionsProps['onSubmit']>()
  render(
    <TooltipProvider>
      {props.extra}
      <ChatInputWithMentions knowledgeFiles={[]} recentFiles={[]} visibleFiles={[]} onSubmit={onSubmit} isProcessing={false} isActive={props.isActive ?? true} />
    </TooltipProvider>,
  )
  return { onSubmit, input: screen.getByPlaceholderText('Type your message...') }
}

function writeCalls() {
  return invoke.mock.calls.filter(([channel]) => channel === 'workspace:writeFile')
}

// Lets pending async work (file reads, ipc) settle before asserting a negative.
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 20))
}

it('attaches a pasted image when the textarea is not focused', async () => {
  const { onSubmit, input } = renderInput()
  const event = paste(document.body, clipboard({ files: [pngFile()] }))
  expect(event.defaultPrevented).toBe(true)

  await waitFor(() => expect(writeCalls()).toHaveLength(1))
  const args = writeCalls()[0]?.[1] as { path: string; data: string; opts: unknown }
  expect(args.path).toMatch(PASTED_PATH)
  expect(args.opts).toEqual({ encoding: 'base64', mkdirp: true })
  expect(args.data).toBe(Buffer.from(PNG_BYTES).toString('base64'))

  const filename = args.path.split('/').pop() ?? ''
  expect(await screen.findByText(filename)).toBeInTheDocument()

  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  const attachments = onSubmit.mock.calls[0]?.[2]
  expect(attachments).toHaveLength(1)
  expect(attachments?.[0]).toMatchObject({ path: args.path, isImage: true, mimeType: 'image/png', filename })
})

it('leaves plain text pasted into the textarea alone', async () => {
  const { input } = renderInput()
  const event = paste(input, clipboard({ text: 'hello world' }))
  await settle()
  expect(event.defaultPrevented).toBe(false)
  expect(writeCalls()).toHaveLength(0)
})

it('lets text win when the clipboard holds text and an image', async () => {
  renderInput()
  const event = paste(document.body, clipboard({ text: 'A1\tB1', files: [pngFile()] }))
  await settle()
  expect(event.defaultPrevented).toBe(false)
  expect(writeCalls()).toHaveLength(0)
})

it.each([
  ['another input', <input key="x" data-testid="elsewhere" />],
  ['a contenteditable editor', <div key="x" data-testid="elsewhere" contentEditable suppressContentEditableWarning>notes</div>],
])('ignores an image pasted into %s', async (_label, extra) => {
  renderInput({ extra })
  const event = paste(screen.getByTestId('elsewhere'), clipboard({ files: [pngFile()] }))
  await settle()
  expect(event.defaultPrevented).toBe(false)
  expect(writeCalls()).toHaveLength(0)
})

it('ignores pastes while the chat is not active', async () => {
  renderInput({ isActive: false })
  const event = paste(document.body, clipboard({ files: [pngFile()] }))
  await settle()
  expect(event.defaultPrevented).toBe(false)
  expect(writeCalls()).toHaveLength(0)
})

it('takes an image pasted into its own textarea before the textarea handler sees it', async () => {
  const { onSubmit, input } = renderInput()
  const reachedTextarea = vi.fn()
  input.addEventListener('paste', reachedTextarea)
  const event = paste(input, clipboard({ files: [pngFile()] }))
  expect(event.defaultPrevented).toBe(true)
  expect(reachedTextarea).not.toHaveBeenCalled()

  await waitFor(() => expect(writeCalls()).toHaveLength(1))
  await screen.findByText(/^pasted-\d{8}-\d{6}\.png$/)
  await settle()
  expect(writeCalls()).toHaveLength(1)

  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  expect(onSubmit.mock.calls[0]?.[2]).toHaveLength(1)
})

it('rejects a pasted image over 10MB', async () => {
  renderInput()
  const file = pngFile()
  Object.defineProperty(file, 'size', { value: 11 * 1024 * 1024 })
  paste(document.body, clipboard({ files: [file] }))
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/^File too large: pasted-.*\(max 10MB\)$/)))
  await settle()
  expect(writeCalls()).toHaveLength(0)
})

it('reports a failed write and adds no attachment', async () => {
  writeFails = true
  const { onSubmit, input } = renderInput()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  paste(document.body, clipboard({ files: [pngFile()] }))
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/^Failed to attach: pasted-/)))
  await settle()
  expect(screen.queryByText(/^pasted-/)).toBeNull()
  fireEvent.keyDown(input, { key: 'Enter' })
  await settle()
  expect(onSubmit).not.toHaveBeenCalled()
})

it('routes a pasted file that has a path through the regular file reader', async () => {
  Object.assign(window, { electronUtils: { getPathForFile: () => 'C:/tmp/a.pdf', getZoomFactor: () => 1 } })
  renderInput()
  const event = paste(document.body, clipboard({ files: [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })] }))
  expect(event.defaultPrevented).toBe(true)
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('shell:readFileBase64', { path: 'C:/tmp/a.pdf' }))
  expect(await screen.findByText('a.pdf')).toBeInTheDocument()
  expect(writeCalls()).toHaveLength(0)
})

it('numbers several images pasted at once', async () => {
  const { onSubmit, input } = renderInput()
  paste(document.body, clipboard({ files: [pngFile(), pngFile()] }))
  await waitFor(() => expect(writeCalls()).toHaveLength(2))
  const paths = writeCalls().map((call) => (call[1] as { path: string }).path)
  expect(paths[0]).toMatch(PASTED_PATH)
  expect(paths[1]).toMatch(/^uploads\/[a-z0-9]{12}\/pasted-\d{8}-\d{6}-2\.png$/)

  await waitFor(() => expect(screen.getAllByText(/^pasted-/)).toHaveLength(2))
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  expect(onSubmit.mock.calls[0]?.[2]).toHaveLength(2)
})

it('ignores a paste while focus sits in a dialog', async () => {
  renderInput({ extra: <div role="dialog"><button type="button">Confirm</button></div> })
  const button = screen.getByRole('button', { name: 'Confirm' })
  button.focus()
  const event = paste(button, clipboard({ files: [pngFile()] }))
  await settle()
  expect(event.defaultPrevented).toBe(false)
  expect(writeCalls()).toHaveLength(0)
})
