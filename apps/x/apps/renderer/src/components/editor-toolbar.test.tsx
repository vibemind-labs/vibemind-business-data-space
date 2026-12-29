import type { Editor } from '@tiptap/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorToolbar } from './editor-toolbar'

afterEach(cleanup)

const editor = { isActive: () => false } as unknown as Editor
const zeigen = (nurLesen?: boolean) => render(
  <EditorToolbar
    editor={editor}
    onImageUpload={vi.fn()}
    onExport={vi.fn()}
    onOpenLiveNote={vi.fn()}
    liveState={{ variant: 'passive', label: 'Make live' }}
    nurLesen={nurLesen}
  />,
)
const titel = () => screen.getAllByRole('button').map((b) => b.title)

describe('EditorToolbar', () => {
  it('nur zum Lesen: allein der Export bleibt', () => {
    zeigen(true)
    expect(titel()).toEqual(['Export'])
  })

  it('sonst bietet sie an, was sie bisher anbot', () => {
    zeigen()
    for (const name of ['Bold (Ctrl+B)', 'Insert Image', 'Export', 'Make this note live']) expect(titel()).toContain(name)
  })
})
