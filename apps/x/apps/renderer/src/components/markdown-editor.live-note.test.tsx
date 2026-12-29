import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Bringt eine CSS-Datei mit, die Node hier nicht laden kann.
vi.mock('react-tweet', () => ({ Tweet: () => null }))
import { MarkdownEditor } from './markdown-editor'

beforeEach(() => {
  Object.assign(window, { ipc: { invoke: async () => ({ success: true, live: null }), on: () => () => {}, send: () => {} } })
})
afterEach(cleanup)

const knopf = async (notePath: string) => {
  render(<MarkdownEditor content="Text" onChange={vi.fn()} onExport={vi.fn()} notePath={notePath} />)
  await screen.findByTitle('Export')
  return screen.queryByTitle('Make this note live')
}

it.each([
  'knowledge/Mitschriften/Anmerkungen/2026-12-28 Probe (0a1b2c3d).md',
  'knowledge/Mitschriften/Kurse/2026-12-28 Probe.md',
  'knowledge/_konflikte/mitschriften/Kurse/Probe.md',
  'knowledge/MITSCHRIFTEN/Probe.md',
])('bietet unter Mitschriften keine Live-Notiz an: %s', async (pfad) => {
  expect(await knopf(pfad)).toBeNull()
})

it.each(['knowledge/Notes/Probe.md', 'knowledge/Notes/Mitschriften.md', 'knowledge/Mitschriften alt/Probe.md'])(
  'überall sonst bleibt der Knopf: %s',
  async (pfad) => { expect(await knopf(pfad)).toBeTruthy() },
)
