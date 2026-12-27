import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => {
  Object.assign(window, { ipc: { invoke: () => Promise.resolve(null), on: () => () => {}, send: () => {} } })
  return { an: true }
})
vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get KALENDER_ENABLED() { return schalter.an },
}))
import { DockSidebar } from './dock-sidebar'
import { SidebarContentPanel } from './sidebar-content'
import { SidebarProvider } from '@/components/ui/sidebar'

const actions = { createNote: vi.fn(), openKnowledgeView: vi.fn(), openWorkspaceAt: vi.fn() } as never
const onOpenKalender = vi.fn()
const leiste = () => render(
  <SidebarProvider>
    <SidebarContentPanel tree={[]} onSelectFile={vi.fn()} knowledgeActions={actions} onOpenKalender={onOpenKalender} activeNav="kalender" />
  </SidebarProvider>,
)
const dock = () => render(
  <SidebarProvider>
    <DockSidebar tree={[]} knowledgeActions={actions} onOpenKalender={onOpenKalender} activeNav="kalender" />
  </SidebarProvider>,
)

beforeEach(() => {
  schalter.an = true
  onOpenKalender.mockClear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('beide Leisten zeigen „Kalender" und rufen den Sprung', () => {
  leiste()
  fireEvent.click(screen.getByText('Kalender'))
  cleanup()
  dock()
  fireEvent.click(screen.getByLabelText('Kalender'))
  expect(onOpenKalender).toHaveBeenCalledTimes(2)
})

it('ohne Schalter steht er in keiner Leiste', () => {
  schalter.an = false
  leiste()
  expect(screen.queryByText('Kalender')).toBeNull()
  expect(screen.getByText('Meetings')).toBeTruthy()
  cleanup()
  dock()
  expect(screen.queryByLabelText('Kalender')).toBeNull()
  expect(screen.getByLabelText('Meetings')).toBeTruthy()
})
