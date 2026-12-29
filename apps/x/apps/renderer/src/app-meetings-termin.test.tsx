import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Baut die echte App.tsx auf; nur die Leisten sind Attrappen. Was die Seite selbst tut, prüft meetings-seite.test.tsx.
vi.hoisted(() => {
  const termin = { kennung: '0a1b2c3d-1111-5222-8333-444455556666', titel: 'Probetermin', beginn: '2026-12-29T09:00:00Z', ende: '2026-12-29T10:00:00Z', stand: 'laeuft' }
  Object.assign(window, {
    ipc: {
      invoke: async (kanal: string) => {
        if (kanal === 'meetings:termine') return { stand: 'da', eintraege: [termin], gesamt: 1, unvollstaendig: false }
        if (kanal === 'meetings:lage') return { ok: true }
        if (kanal === 'workspace:exists') return { exists: false }
        if (kanal === 'workspace:readdir') return []
        // Alles andere antwortet nie: diese Teile der App bleiben im Ladezustand.
        return new Promise(() => {})
      },
      on: () => () => {},
      send: () => {},
    },
  })
})
// Die ganze App aufzubauen dauert unter Last länger als die üblichen fünf Sekunden.
vi.setConfig({ testTimeout: 30_000 })

vi.mock('react-tweet', () => ({ Tweet: () => null }))
vi.mock('@/lib/feature-flags', async (echt) => ({ ...(await echt<typeof import('@/lib/feature-flags')>()), MEETINGS_ENABLED: true }))
vi.mock('@/components/dock-sidebar', () => ({ DockSidebar: () => null, DOCK_GUTTER_PX: 0, LAST_SPACE_STORAGE_KEY: 'x' }))
vi.mock('@/components/sidebar-content', () => ({
  SidebarContentPanel: (p: { onOpenMeetings: () => void }) => <button onClick={p.onOpenMeetings}>Leiste: Meetings</button>,
}))
import { ThemeProvider } from '@/contexts/theme-context'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('ein Klick auf „Meetings“ in der Leiste führt aus einem offenen Termin zurück zur Liste', async () => {
  render(<ThemeProvider><App /></ThemeProvider>)
  const leiste = screen.getByRole('button', { name: 'Leiste: Meetings' })
  fireEvent.click(leiste)
  fireEvent.click(await screen.findByRole('button', { name: /Probetermin/ }))
  await screen.findByTestId('termin-flaeche')
  fireEvent.click(leiste)
  await screen.findByRole('button', { name: /Probetermin/ })
  expect(screen.queryByTestId('termin-flaeche')).toBeNull()
})
