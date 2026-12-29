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

/** VibeMind: Startargument, mit dem die voice-App die Freigaben aus Sales auf der Todo-Seite einschaltet. */
export const FREIGABEN_ARG = '--vibemind-freigaben';

export function freigabenEnabled(argv: readonly string[]): boolean {
  return argv.includes(FREIGABEN_ARG);
}

/** VibeMind: Startargument, mit dem die voice-App in „Meetings“ Termine, Bericht und Handbuch aus Sales einschaltet. */
export const MEETINGS_ARG = '--vibemind-meetings';

export function meetingsEnabled(argv: readonly string[]): boolean {
  return argv.includes(MEETINGS_ARG);
}

/** Die Kennung einer Mitschrift oder eines Termins in Sales: eine UUID, klein geschrieben. */
export const MITSCHRIFT_KENNUNG = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Was die voice-App über ihre Blätter aus Sales meldet (Kanäle `kalender:stand`, `freigaben:stand`, `meetings:stand`). */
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

/** Wie es um den Bot eines Termins steht. Sales liefert dieselben Wörter. */
export const TERMIN_STAENDE = [
  'laeuft',
  'pausiert',
  'wartet',
  'kommt',
  'ohne-bot',
  'kein-link',
  'ohne-aufnahme',
  'beendet',
  'pruefen',
] as const;
export type TerminStand = (typeof TERMIN_STAENDE)[number];
