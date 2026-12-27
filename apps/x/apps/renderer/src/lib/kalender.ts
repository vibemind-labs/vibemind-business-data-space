import { KALENDER_ENABLED } from './feature-flags'

/** Der Sprung in den Kalender aus Sales. Ohne den Schalter der VibeMind-App führt der Link nirgends hin. */
export function kalenderAusLink(url: string, an: boolean = KALENDER_ENABLED): { type: 'kalender' } | null {
  // Manche Systeme machen aus rowboat://open?… ein rowboat://open/?…, wie bei parseSpacesLink.
  const m = /^rowboat:\/\/open\/?\?(.*)$/.exec(url)
  if (!an || !m) return null
  return new URLSearchParams(m[1]).get('type') === 'kalender' ? { type: 'kalender' } : null
}
