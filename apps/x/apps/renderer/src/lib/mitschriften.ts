import { parse as parseYaml } from 'yaml'
import { flags } from '@x/shared'
import { istMitschrift } from '@/lib/erzeugte-seite'
import { splitFrontmatter } from '@/lib/frontmatter'

export const MITSCHRIFTEN_ROOT = 'knowledge/Mitschriften'
/** Die eigenen Notizen zu Mitschriften. Den Ordner fasst der Lauf, der die Mitschriften schreibt, nie an. */
export const ANMERKUNGEN_ROOT = `${MITSCHRIFTEN_ROOT}/Anmerkungen`

/** Liegt die Notiz in einem Ordner „Mitschriften“? Dieselbe Regel wie im Kern (knowledge/mitschriften.ts): jede Tiefe, jede Schreibung. */
export function unterMitschriften(pfad: string): boolean {
  return pfad.split('/').some((teil) => teil.toLowerCase() === 'mitschriften')
}

/** Liegt die Notiz dort, wo der Lauf die Mitschriften ablegt, und nicht bei den Anmerkungen? */
export function istMitschriftPfad(pfad: string): boolean {
  const klein = pfad.toLowerCase()
  return klein.startsWith(`${MITSCHRIFTEN_ROOT.toLowerCase()}/`) && !klein.startsWith(`${ANMERKUNGEN_ROOT.toLowerCase()}/`)
}

const OHNE_TITEL = 'Mitschrift'
const TAG = /^\d{4}-\d{2}-\d{2}$/
// Was Windows im Namen verbietet, dazu, was in einem [[Verweis]] eine Bedeutung hat.
// eslint-disable-next-line no-control-regex
const NICHT_IM_NAMEN = /[<>:"/\\|?*[\]#^\u0000-\u001f\u007f]/g
/** Ein Dateiname fasst auf Linux 255 Byte; Tag, Kennung und der Zusatz beim Schreiben brauchen auch Platz. */
const MAX_TITEL_BYTES = 120

export interface Mitschrift {
  kennung: string
  titel: string
  /** Tag des Termins (JJJJ-MM-TT); leer, wenn der Kopf keinen nennt. */
  datum: string
  handbuch: boolean
}

/** Was der Kopf einer Mitschrift aus Sales nennt; null bei jeder anderen Notiz und ohne gültige Kennung. */
export function mitschriftAus(frontmatter: string | null): Mitschrift | null {
  if (frontmatter === null || !istMitschrift(frontmatter)) return null
  let kopf: unknown
  try {
    kopf = parseYaml(frontmatter.replace(/^---\r?\n/, '').replace(/\r?\n---\s*$/, ''))
  } catch {
    return null
  }
  if (typeof kopf !== 'object' || kopf === null) return null
  const { schluessel, titel, datum, handbuch } = kopf as Record<string, unknown>
  if (typeof schluessel !== 'string' || !flags.MITSCHRIFT_KENNUNG.test(schluessel)) return null
  return {
    kennung: schluessel,
    titel: (typeof titel === 'string' && titel.trim()) || OHNE_TITEL,
    datum: typeof datum === 'string' && TAG.test(datum) ? datum : '',
    handbuch: handbuch === 'ja',
  }
}

function titelImNamen(titel: string): string {
  const sauber = titel.normalize('NFC').replace(NICHT_IM_NAMEN, ' ')
    // Der Kern lehnt jeden Pfad mit „..“ ab, und eine Datei mit Punkt am Anfang ist versteckt.
    .replace(/\.{2,}/g, '…').replace(/^[\s.]+/, '')
    .replace(/\s+/g, ' ').trim()
  const bytes = new TextEncoder()
  let kurz = ''
  let laenge = 0
  for (const zeichen of sauber) {
    laenge += bytes.encode(zeichen).length
    if (laenge > MAX_TITEL_BYTES) break
    kurz += zeichen
  }
  return kurz.replace(/[ .]+$/, '') || OHNE_TITEL
}

type Termin = Pick<Mitschrift, 'kennung' | 'titel' | 'datum'>

/** Die Kennung im Kopf einer Anmerkung; leer, wenn er sie nicht (mehr) nennt. */
async function kennungIn(path: string): Promise<string> {
  const { raw } = splitFrontmatter((await window.ipc.invoke('workspace:readFile', { path })).data)
  return /^mitschrift:[ \t]*["']?([^"'\s]*)/m.exec(raw ?? '')?.[1] ?? ''
}

async function suchenOderAnlegen({ kennung, titel, datum }: Termin): Promise<string> {
  // Nur die Kennung zählt: Titel, Art und Tag der Mitschrift können sich seit dem Anlegen geändert haben.
  const lang = ` (${kennung}).md`
  let endung = ` (${kennung.slice(0, 8)}).md`
  if ((await window.ipc.invoke('workspace:exists', { path: ANMERKUNGEN_ROOT })).exists) {
    const eintraege = await window.ipc.invoke('workspace:readdir', {
      path: ANMERKUNGEN_ROOT,
      opts: { recursive: false, includeHidden: false, includeStats: false },
    })
    const mitEndung = (e: string) => eintraege.filter((x) => x.kind === 'file' && x.name.endsWith(e))
    let ohneKopf: string | null = null
    for (const { path } of [...mitEndung(lang), ...mitEndung(endung)]) {
      const gefunden = await kennungIn(path)
      if (gefunden === kennung) return path
      if (gefunden) endung = lang // Der kurze Name gehört schon einer anderen Mitschrift.
      else ohneKopf ??= path
    }
    if (ohneKopf) return ohneKopf
  }
  const path = `${ANMERKUNGEN_ROOT}/${[datum, titelImNamen(titel)].filter(Boolean).join(' ')}${endung}`
  // Sie kann seit der Suche entstanden sein, etwa in einem anderen Fenster.
  if ((await window.ipc.invoke('workspace:exists', { path })).exists) return path
  await window.ipc.invoke('workspace:writeFile', {
    path,
    data: `---\nmitschrift: ${kennung}\n---\n\n# Anmerkungen: ${titel.replace(/\s+/g, ' ').trim()}\n\n`,
    opts: { encoding: 'utf8', mkdirp: true },
  })
  return path
}

// Ein zweiter Klick, während der erste noch sucht, fände auch nichts und überschriebe dessen neue Datei.
const unterwegs = new Map<string, Promise<string>>()

/** Der Pfad zur eigenen Notiz zu dieser Mitschrift; beim ersten Mal wird sie angelegt, eine vorhandene nie überschrieben. */
export function anmerkungOeffnen(termin: Termin): Promise<string> {
  const laufend = unterwegs.get(termin.kennung)
  if (laufend) return laufend
  const neu = suchenOderAnlegen(termin).finally(() => unterwegs.delete(termin.kennung))
  unterwegs.set(termin.kennung, neu)
  return neu
}
