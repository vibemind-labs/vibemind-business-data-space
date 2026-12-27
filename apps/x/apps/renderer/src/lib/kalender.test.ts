import { beforeEach, expect, it, vi } from 'vitest'

const schalter = vi.hoisted(() => ({ an: false }))
vi.mock('@/lib/feature-flags', async (echt) => ({
  ...(await echt<typeof import('@/lib/feature-flags')>()),
  get KALENDER_ENABLED() { return schalter.an },
}))
import { getAppActionCardData, type ToolCall } from './chat-conversation'
import { kalenderAusLink } from './kalender'

beforeEach(() => { schalter.an = false })

it('nur der eigene Link und nur mit Schalter', () => {
  expect(kalenderAusLink('rowboat://open?type=kalender', true)).toEqual({ type: 'kalender' })
  expect(kalenderAusLink('rowboat://open/?type=kalender', true)).toEqual({ type: 'kalender' })
  expect(kalenderAusLink('rowboat://open?type=kalender', false)).toBeNull()
  expect(kalenderAusLink('rowboat://open?type=kalender')).toBeNull() // Vorgabe: Schalter aus
  for (const url of ['rowboat://open?type=meetings', 'rowboat://action?type=kalender', 'https://example.test/open?type=kalender', '', 'rowboat://open']) {
    expect(kalenderAusLink(url, true)).toBeNull()
  }
})

it('die Karte sagt nur mit Schalter, der Kalender sei geöffnet', () => {
  const karte = (view: string) => getAppActionCardData({
    id: 't1', name: 'app-navigation', input: { action: 'open-view', view }, status: 'completed', timestamp: 0,
    result: { success: true, action: 'open-view', view },
  } satisfies ToolCall)
  expect(karte('kalender')).toEqual({ action: 'open-view', label: 'Kalender is only available inside the VibeMind app' })
  expect(karte('meetings')).toEqual({ action: 'open-view', label: 'Opened meetings' })
  schalter.an = true
  expect(karte('kalender')).toEqual({ action: 'open-view', label: 'Opened Kalender' })
})
