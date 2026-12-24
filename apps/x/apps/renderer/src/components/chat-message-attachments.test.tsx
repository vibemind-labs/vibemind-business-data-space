import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChatMessageAttachments } from './chat-message-attachments'

const image = (filename: string) => ({ path: `/tmp/${filename}`, filename, mimeType: 'image/png', thumbnailUrl: `data:image/png;base64,${filename}` })
afterEach(cleanup)

describe('message image carousel', () => {
  it('opens the clicked image, navigates only message images, and resets zoom', () => {
    render(<>
      <ChatMessageAttachments attachments={[
        image('first.png'),
        { path: '/tmp/doc.pdf', filename: 'doc.pdf', mimeType: 'application/pdf' },
        { ...image('frame.png'), isVideoFrame: true },
        image('second.png'),
        image('third.png'),
      ]} />
      <ChatMessageAttachments attachments={[image('other.png')]} />
    </>)
    fireEvent.click(screen.getByRole('button', { name: 'Preview second.png' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img', { name: 'second.png' })).toBeInTheDocument()
    expect(within(dialog).getByRole('status')).toHaveTextContent('2 of 3')
    fireEvent.click(within(dialog).getByRole('img'))
    expect(within(dialog).getByRole('img').style.transform).toContain('scale(2.5)')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next image' }))
    expect(within(dialog).getByRole('img', { name: 'third.png' }).style.transform).toContain('scale(1)')
    expect(within(dialog).getByRole('button', { name: 'Next image' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(within(dialog).getByRole('status')).toHaveTextContent('3 of 3')
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous image' }))
    expect(within(dialog).getByRole('img', { name: 'first.png' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Previous image' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Preview second.png' }))
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('2 of 3')
  })

  it('omits navigation for a single image and closes with the close button', () => {
    render(<ChatMessageAttachments attachments={[image('only.png')]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Preview only.png' }))
    expect(screen.queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close image preview' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('message image source', () => {
  type Read = { data: string; mimeType: string; size: number }
  const stubIpc = (invoke: (channel: string, args: unknown) => Promise<Read>) => {
    (window as unknown as { ipc: { invoke: typeof invoke } }).ipc = { invoke }
  }
  const pending = () => {
    let settle: { resolve: (value: Read) => void; reject: (reason: Error) => void } | undefined
    const invoke = vi.fn((channel: string, args: unknown) => {
      void channel
      void args
      return new Promise<Read>((resolve, reject) => { settle = { resolve, reject } })
    })
    return { invoke, resolve: (value: Read) => settle?.resolve(value), reject: (reason: Error) => settle?.reject(reason) }
  }
  const src = (name: string) => screen.getByRole('img', { name }).getAttribute('src') ?? ''

  it('shows a workspace-relative image through the core read and never as a file URL', async () => {
    const read = pending()
    stubIpc(read.invoke)
    render(<ChatMessageAttachments attachments={[{ path: 'uploads/abc123/pasted.png', filename: 'pasted.png', mimeType: 'image/png' }]} />)
    expect(src('pasted.png')).toBe('')
    expect(read.invoke).toHaveBeenCalledWith('shell:readFileBase64', { path: 'uploads/abc123/pasted.png' })
    await act(async () => { read.resolve({ data: 'QUJD', mimeType: 'image/png', size: 3 }) })
    expect(src('pasted.png')).toBe('data:image/png;base64,QUJD')
  })

  it('leaves a workspace-relative image without a source when the read fails', async () => {
    const read = pending()
    stubIpc(read.invoke)
    render(<ChatMessageAttachments attachments={[{ path: 'uploads\\abc123\\pasted.png', filename: 'pasted.png', mimeType: 'image/png' }]} />)
    await act(async () => { read.reject(new Error('not found')) })
    expect(src('pasted.png')).toBe('')
  })

  it.each([
    ['/tmp/local.png', 'file:///tmp/local.png'],
    ['D:\\bilder\\local.png', 'file:///D:/bilder/local.png'],
  ])('keeps the file URL as fallback for the absolute path %s', async (path, expected) => {
    const read = pending()
    stubIpc(read.invoke)
    render(<ChatMessageAttachments attachments={[{ path, filename: 'local.png', mimeType: 'image/png' }]} />)
    expect(src('local.png')).toBe(expected)
    await act(async () => { read.reject(new Error('not readable')) })
    expect(src('local.png')).toBe(expected)
  })
})
