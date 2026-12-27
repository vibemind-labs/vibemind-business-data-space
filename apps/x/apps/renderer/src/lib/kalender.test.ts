import { expect, it } from 'vitest'
import { kalenderAusLink } from './kalender'

it('nur der eigene Link und nur mit Schalter', () => {
  expect(kalenderAusLink('rowboat://open?type=kalender', true)).toEqual({ type: 'kalender' })
  expect(kalenderAusLink('rowboat://open/?type=kalender', true)).toEqual({ type: 'kalender' })
  expect(kalenderAusLink('rowboat://open?type=kalender', false)).toBeNull()
  expect(kalenderAusLink('rowboat://open?type=kalender')).toBeNull() // Vorgabe: Schalter aus
  for (const url of ['rowboat://open?type=meetings', 'rowboat://action?type=kalender', 'https://example.test/open?type=kalender', '', 'rowboat://open']) {
    expect(kalenderAusLink(url, true)).toBeNull()
  }
})
