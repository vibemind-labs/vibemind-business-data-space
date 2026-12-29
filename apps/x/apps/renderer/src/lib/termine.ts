import type { flags, ipc } from '@x/shared'

/** Der Satz je Meldung der voice-App, in der Liste und an der Stelle des Blattes; `null` = kein Hinweis. */
export const TERMINE_TEXT = {
  laedt: 'Termine werden geladen …',
  da: null,
  'andere-marke': 'Termine gibt es nur bei der Marke, zu der Sales gehört',
  'kein-zugang': 'Kein Zugang zu Sales',
  anmelden: 'Bitte in Sales anmelden',
  'nicht-erreichbar': 'Sales ist nicht erreichbar',
  veraltet: 'Dieses Sales kann Termine hier noch nicht zeigen',
} as const satisfies Record<flags.KalenderStand, string | null>

export const TERMIN_STAND_TEXT = {
  laeuft: 'Aufnahme läuft',
  pausiert: 'Aufnahme pausiert',
  wartet: 'Bot wartet auf Einlass',
  kommt: 'Bot kommt',
  'ohne-bot': 'ohne Bot',
  'kein-link': 'kein Meeting-Link',
  'ohne-aufnahme': 'ohne Aufnahme',
  beendet: 'Aufnahme beendet',
  pruefen: 'bitte nachsehen',
} as const satisfies Record<flags.TerminStand, string>

/** Sales liefert heute und die nächsten drei Tage. */
const TAGE_NACH_HEUTE = 3

const wochentag = (d: Date, laenge: 'short' | 'long') => d.toLocaleDateString('de-DE', { weekday: laenge })
const datum = (d: Date) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
/** Zählt Kalendertage der Ortszeit; Stunden und Zeitumstellung spielen keine Rolle. */
const tagNummer = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000

/** Die Uhrzeit des Beginns; liegt er vor heute, mit dem Tag davor: „gestern 23:00“, „28.12. 23:00“. */
export function beginnText(zeit: string, jetzt: number): string {
  const beginn = new Date(zeit)
  const uhrzeit = beginn.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  const tageHer = tagNummer(new Date(jetzt)) - tagNummer(beginn)
  if (tageHer <= 0) return uhrzeit
  return `${tageHer === 1 ? 'gestern' : datum(beginn)} ${uhrzeit}`
}

/** Der letzte Tag, für den die Liste gilt, etwa „Donnerstag, 31.12.“. */
export function letzterTagText(jetzt: number): string {
  const heute = new Date(jetzt)
  const tag = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + TAGE_NACH_HEUTE)
  return `${wochentag(tag, 'long')}, ${datum(tag)}`
}

/** Die Termine je Tag, früheste zuerst. Was vor heute begann, läuft noch und steht deshalb unter „Heute“. */
export function nachTagen(eintraege: ipc.TerminEintrag[], jetzt: number): Array<{ tag: string; eintraege: ipc.TerminEintrag[] }> {
  const heute = tagNummer(new Date(jetzt))
  const tage: Array<{ tag: string; eintraege: ipc.TerminEintrag[] }> = []
  for (const e of [...eintraege].sort((a, b) => Date.parse(a.beginn) - Date.parse(b.beginn))) {
    const beginn = new Date(e.beginn)
    const abstand = tagNummer(beginn) - heute
    const tag = abstand <= 0 ? 'Heute' : abstand === 1 ? 'Morgen' : `${wochentag(beginn, 'short')} ${datum(beginn)}`
    const letzter = tage.at(-1)
    if (letzter?.tag === tag) letzter.eintraege.push(e)
    else tage.push({ tag, eintraege: [e] })
  }
  return tage
}

/** Zählt die Aufrufe von „Meetings“ (MeetingsSeite): jeder führt aus einem offenen Termin zurück zur Liste. */
export function meetingsRufZaehlen(rufe: number, verlangt: { type: string }): number {
  return verlangt.type === 'meetings' ? rufe + 1 : rufe
}
