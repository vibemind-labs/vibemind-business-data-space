import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import type { Editor } from '@tiptap/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('react-tweet', () => ({ Tweet: () => null }))
import { MarkdownEditor } from './markdown-editor'

beforeEach(() => {
  Object.assign(window, { ipc: { invoke: () => new Promise(() => {}), on: () => () => {}, send: () => {} } })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  // jsdom misst nicht, ProseMirror und die Vorschlagsliste fragen danach.
  Object.assign(document, { elementFromPoint: () => null })
  Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => new DOMRect() })
  Object.assign(Element.prototype, { scrollIntoView: () => {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const flaeche = () => document.querySelector<HTMLElement & { editor: Editor }>('.ProseMirror')

/** Tippt `[[text`, nimmt den ersten Vorschlag mit Enter und sagt, was dabei angelegt werden sollte. */
async function waehle(text: string) {
  const onCreate = vi.fn()
  render(
    <MarkdownEditor
      content="" onChange={() => {}} notePath="knowledge/Notes/A.md"
      wikiLinks={{ files: ['Notes/Da.md'], recent: ['Notes/Weg.md', 'Notes/Da.md'], onOpen: () => {}, onCreate }}
    />,
  )
  await waitFor(() => expect(flaeche()).toBeTruthy())
  act(() => { flaeche()!.editor.commands.insertContent(`[[${text}`) })
  await waitFor(() => expect(document.querySelector('[cmdk-item]')).toBeTruthy())
  const angeboten = [...document.querySelectorAll('[cmdk-item]')].map((e) => e.textContent)
  fireEvent.keyDown(flaeche()!, { key: 'Enter' })
  await waitFor(() => expect(flaeche()?.querySelector('[data-path]')).toBeTruthy())
  return { angeboten, angelegt: onCreate.mock.calls.flat(), verweis: flaeche()!.querySelector('[data-path]')!.getAttribute('data-path') }
}

it('einen Vorschlag zu nehmen legt keine Notiz an, auch wenn sie gerade gelöscht wurde', async () => {
  expect(await waehle('Notes/Da')).toEqual({ angeboten: ['Da'], angelegt: [], verweis: 'Notes/Da.md' })
})

it('eine gelöschte Notiz steht nicht mehr unter den zuletzt geöffneten, nur „Create“ legt sie an', async () => {
  expect(await waehle('Notes/Weg')).toEqual({ angeboten: ['Create "Weg"'], angelegt: ['Notes/Weg.md'], verweis: 'Notes/Weg.md' })
})

it('ein neuer Name wird angelegt', async () => {
  expect(await waehle('Neu')).toEqual({ angeboten: ['Create "Neu"'], angelegt: ['Neu.md'], verweis: 'Neu.md' })
})
