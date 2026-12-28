/**
 * Erzeugte Seiten: Notizen, die ein Programm schreibt und aktuell hält.
 *
 * Sie tragen im Kopf die Zeile `erzeugt_von: <wer>`. Der Editor schreibt
 * eine Notiz beim Speichern in seiner eigenen Schreibweise neu. Bei einer
 * erzeugten Seite sieht das für das Programm wie eine Änderung von Hand
 * aus, und es fasst die Seite danach nicht mehr an. Deshalb zeigt Rowboat
 * solche Seiten nur an, bis der Mensch sie ausdrücklich freigibt.
 *
 * Die Zeile tragen auch Notizen anderer Programme (etwa die Firmen-Notizen
 * aus den Geschäftsdaten). Die bleiben, wie sie sind: gesperrt wird nur,
 * was in SPERR_ERZEUGER steht.
 */

/** Programme, deren Seiten Rowboat nur anzeigt: die beiden Schreiber der Doku-Schleife. */
export const SPERR_ERZEUGER: readonly string[] = ['doku-loop', 'selbstbild']

const ZEILE = /^erzeugt_von:[ \t]*(.*?)[ \t]*$/

/** Wer die Seite erzeugt hat – oder null bei einer Seite von Hand. */
export function erzeugtVon(frontmatter: string | null): string | null {
  if (!frontmatter) return null
  for (const zeile of frontmatter.split(/\r?\n/)) {
    const treffer = ZEILE.exec(zeile)
    if (!treffer) continue
    const wert = treffer[1].replace(/^(["'])(.*)\1$/, '$2').trim()
    return wert || null
  }
  return null
}

/** Der Erzeuger, wenn Rowboat seine Seiten nur anzeigt – sonst null. */
export function gesperrterErzeuger(frontmatter: string | null): string | null {
  const wer = erzeugtVon(frontmatter)
  return wer !== null && SPERR_ERZEUGER.includes(wer) ? wer : null
}

/** Ob Rowboat die Seite nur anzeigt, also weder ändern lässt noch speichert. */
export function istNurAnzeige(frontmatter: string | null, freigegeben: boolean): boolean {
  return !freigegeben && gesperrterErzeuger(frontmatter) !== null
}
