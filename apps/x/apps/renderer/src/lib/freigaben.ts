import type { flags } from '@x/shared'

/**
 * Der Satz je Meldung der voice-App, in der Liste und an der Stelle des Blattes; `null` = kein Hinweis.
 * `andere-marke` zeigt nur das Blatt (die Marke wechselte, während es offen war); die Liste fehlt dann ganz.
 */
export const FREIGABEN_TEXT = {
  laedt: 'Freigaben werden geladen …',
  da: null,
  'andere-marke': 'Diese Freigabe gehört zu einer anderen Marke. Unter „Todos“ steht die aktuelle Liste.',
  'kein-zugang': 'Kein Zugang zu Sales',
  anmelden: 'Bitte in Sales anmelden',
  'nicht-erreichbar': 'Sales ist nicht erreichbar',
  veraltet: 'Dieses Sales kann Freigaben hier noch nicht zeigen',
} as const satisfies Record<flags.KalenderStand, string | null>

/** Seit wann etwas wartet, in Worten. Ohne lesbare Zeit leer. */
export function seitText(seit: string | null, jetzt: number): string {
  if (seit === null) return ''
  const start = new Date(seit)
  const minuten = Math.floor((jetzt - start.getTime()) / 60_000)
  if (Number.isNaN(minuten)) return ''
  if (minuten < 1) return 'gerade eben'
  if (minuten < 60) return `seit ${minuten} Min.`
  if (minuten < 24 * 60) return `seit ${Math.floor(minuten / 60)} Std.`
  // Ab hier zählen Kalendertage, sonst hieße vorgestern Abend noch „gestern“.
  const heute = new Date(jetzt)
  const tage = Math.round(
    (Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate())
      - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000,
  )
  return tage <= 1 ? 'seit gestern' : `seit ${tage} Tagen`
}

/**
 * Zählt die Aufrufe von „Todos“ (TodoSeite): jeder führt aus einem offenen Blatt zurück zur Liste. Es zählt das verlangte
 * Ziel: die abgeschaltete E-Mail-Ansicht landet nur ersatzweise dort und soll das Blatt nicht schließen.
 */
export function todosRufZaehlen(rufe: number, verlangt: { type: string }): number {
  return verlangt.type === 'home' ? rufe + 1 : rufe
}
