import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const lage = vi.hoisted(() => ({ schalter: true, google: false }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get KALENDER_ENABLED() { return lage.schalter },
}))
vi.mock('@/components/settings-dialog', () => ({ SettingsDialog: () => null }))
import { MeetingsView } from './meetings-view'

const onOpenKalender = vi.fn()
const zeigen = () => render(
  <MeetingsView onOpenNote={vi.fn()} onTakeMeetingNotes={vi.fn()} meetingState="idle" meetingSummarizing={false} onOpenKalender={onOpenKalender} />,
)
beforeEach(() => {
  lage.schalter = true
  lage.google = false
  onOpenKalender.mockClear()
  Object.assign(window, {
    ipc: {
      invoke: async (c: string) =>
        c === 'oauth:getState' ? { config: { google: { connected: lage.google } } } : c === 'workspace:exists' ? { exists: false } : [],
      on: () => () => {},
      send: () => {},
    },
  })
})
afterEach(cleanup)

it('mit Schalter: Verweis statt der Aufforderung, Google zu verbinden', async () => {
  zeigen()
  fireEvent.click(await screen.findByRole('button', { name: 'Kalender öffnen' }))
  expect(onOpenKalender).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Termine stehen im Kalender.')).toBeTruthy()
  expect(screen.queryByText(/Connect your calendar/)).toBeNull()
})

it('ohne Schalter bleibt die Aufforderung wie bisher', async () => {
  lage.schalter = false
  zeigen()
  expect(await screen.findByRole('button', { name: /Connect your calendar/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Kalender öffnen' })).toBeNull()
})

it('wer Google verbunden hat, sieht mit Schalter dieselbe Seite wie bisher', async () => {
  lage.google = true
  zeigen()
  expect(await screen.findByText('Coming up')).toBeTruthy()
  await new Promise((r) => setTimeout(r, 30))
  expect(screen.queryByRole('button', { name: 'Kalender öffnen' })).toBeNull()
})
