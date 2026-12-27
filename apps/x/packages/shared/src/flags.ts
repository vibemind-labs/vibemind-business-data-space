// Spaces is part of the default product experience. Keep this helper so the
// preload-to-renderer feature-flags bridge remains consistent as other flags
// are added.
export function spacesEnabled(): boolean {
  return true;
}

/** VibeMind: Startargument, mit dem die voice-App den Kalender aus Sales in Rowboat einschaltet. */
export const KALENDER_ARG = '--vibemind-kalender';

export function kalenderEnabled(argv: readonly string[]): boolean {
  return argv.includes(KALENDER_ARG);
}

/** Was die voice-App über ihr Kalenderblatt meldet (Kanal `kalender:stand`). */
export const KALENDER_STAENDE = [
  'laedt',
  'da',
  'andere-marke',
  'kein-zugang',
  'anmelden',
  'nicht-erreichbar',
  'veraltet',
] as const;
export type KalenderStand = (typeof KALENDER_STAENDE)[number];
