import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { konzept } from '@x/shared'
import { ansichtLageBeobachten, ansichtLageMessen, type AnsichtLage } from '@/lib/ansicht-lage'
import { noteOpenRequest } from '@/lib/konzept-flaeche'
import { toKnowledgePath } from '@/lib/wiki-links'
import { lesefassung, type LeseKnoten, type LeseTag } from '@/lib/konzept-lesefassung'

/** Grundformat je Tag (nur Klassen, nie Attribute aus der Datei). */
const KLASSE: Partial<Record<LeseTag, string>> = {
  h1: 'mt-4 mb-2 text-xl font-semibold',
  h2: 'mt-4 mb-2 text-lg font-semibold',
  h3: 'mt-3 mb-1 text-base font-semibold',
  h4: 'mt-3 mb-1 text-sm font-semibold',
  h5: 'mt-2 mb-1 text-sm font-semibold',
  h6: 'mt-2 mb-1 text-sm font-semibold',
  p: 'my-2',
  div: 'my-1',
  ul: 'my-2 list-disc pl-6',
  ol: 'my-2 list-decimal pl-6',
  dt: 'font-semibold',
  dd: 'mb-1 pl-4',
  blockquote: 'my-3 border-l-4 border-border pl-3 italic',
  pre: 'my-2 overflow-x-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs',
  code: 'font-mono text-[0.9em]',
  hr: 'my-4 border-border',
  table: 'my-2 border-collapse text-xs',
  th: 'border border-border px-2 py-1 text-left font-semibold',
  td: 'border border-border px-2 py-1 align-top',
}

function zeichne(knoten: LeseKnoten[]): ReactNode[] {
  return knoten.map((n, i) =>
    n.k === 'text' ? n.v : createElement(n.tag, { key: i, className: KLASSE[n.tag] }, n.kinder.length > 0 ? zeichne(n.kinder) : undefined),
  )
}

const BILDART: Record<string, string> = { slide: 'Folie', avatar_slide: 'Avatar + Folie', avatar_gross: 'Avatar groß', clip: 'Clip' }

function text(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : ''
}

function Feld({ name, wert }: { name: string; wert: unknown }) {
  const t = text(wert)
  if (t === '') return null
  return (
    <p className="my-1">
      <span className="font-semibold">{name}:</span> {t}
    </p>
  )
}

/** Der Datenblock eines Videokonzepts als Text: die Seite zeichnet ihn sonst erst im (hier nicht laufenden) Skript. */
function VideoDaten({ video }: { video: konzept.VideoKonzept }) {
  const stufen = Array.isArray(video.stufen) ? video.stufen : []
  const steuerung = konzept.steuerungPaare(video.steuerung)
  return (
    <div className="mt-4 border-t border-border pt-3">
      <h2 className="mb-2 text-lg font-semibold">Videokonzept</h2>
      <Feld name="Thema" wert={video.thema} />
      <Feld name="Zielgruppe" wert={video.zielgruppe} />
      <Feld name="Minuten" wert={video.minuten} />
      <Feld name="Hook" wert={video.hook} />
      <Feld name="Kernaussage" wert={video.kernaussage} />
      {steuerung.length > 0 && (
        <div className="my-3">
          <h3 className="mb-1 text-base font-semibold">Steuerung</h3>
          {steuerung.map(([name, wert]) => (
            <Feld key={name} name={name} wert={wert} />
          ))}
        </div>
      )}
      {stufen.map((stufe, i) => (
        <div key={i} className="my-3">
          <h3 className="mb-1 text-base font-semibold">{text(stufe?.name) || `Stufe ${i + 1}`}</h3>
          <ol className="list-decimal pl-6">
            {(Array.isArray(stufe?.szenen) ? stufe.szenen : []).map((szene, j) => (
              <li key={j} className="my-1">
                {text(szene?.kurz)}
                {BILDART[text(szene?.bildart)] && <span className="text-muted-foreground"> · {BILDART[text(szene?.bildart)]}</span>}
                {text(szene?.notiz) !== '' && <div className="text-xs text-muted-foreground">{text(szene?.notiz)}</div>}
              </li>
            ))}
          </ol>
        </div>
      ))}
      <Feld name="Abschluss" wert={video.abschluss} />
      <Feld name="Auftrag" wert={video.auftrag} />
    </div>
  )
}

/**
 * Lesefassung statt Seite, wenn kein Gastbereich eingerichtet ist: Text und Grundformat aus der Datei plus der
 * Datenblock als Text. Kein Rahmen, kein Gast, nichts aus der Datei läuft, Links sind nicht klickbar; nur die Bezüge
 * des Datenblocks öffnen ihre Notiz.
 */
/** Kurzer Satz neben dem Umschalter, je Ergebnis von „Gezeichnet". */
export const ZEICHNEN_HINWEIS = {
  laeuft: 'Wird gezeichnet …',
  eigenesFenster: 'Gezeichnet gibt es nur in VibeMind.',
  fehler: 'Konnte nicht gezeichnet werden, hier die Lesefassung.',
} as const

/** Satz neben einem Bezug, dessen Datei es nicht (mehr) gibt. */
export const NOTIZ_FEHLT = 'Diese Notiz gibt es nicht.'

/** Dateien, die ein Bezug meinen kann, in dieser Reihenfolge: die Notiz, sonst das Konzept am selben Ort. Leer: nur Text. */
function bezugDateien(bezug: string): string[] {
  const pfad = toKnowledgePath(bezug.trim().replace(/^\[\[/, '').replace(/\]\]$/, ''))
  if (pfad === null || /[:<>"|?*]/.test(pfad) || noteOpenRequest({ type: 'rowboat:notiz-oeffnen', pfad }) !== pfad) return []
  return pfad.endsWith('.md') ? [pfad, pfad.replace(/\.md$/, '.html')] : [pfad]
}

/** Ein Bezug aus dem Datenblock: ein Klick zeigt die Notiz. Der Text bleibt, wie er in der Datei steht. */
function Bezug({ bezug }: { bezug: string }) {
  const [fehlt, setFehlt] = useState(false)
  const dateien = bezugDateien(bezug)
  if (dateien.length === 0) return <>{bezug}</>
  const oeffnen = async () => {
    setFehlt(false)
    try {
      for (const path of dateien) {
        if (!(await window.ipc.invoke('workspace:exists', { path })).exists) continue
        window.dispatchEvent(new CustomEvent('rowboat:open-note', { detail: { path } }))
        return
      }
    } catch {
      // Rowboat antwortet nicht: wie „nicht gefunden“, der Klick darf nicht still verpuffen.
    }
    setFehlt(true)
  }
  return (
    <>
      <button type="button" onClick={() => void oeffnen()} className="text-left underline underline-offset-2 hover:text-primary">
        {bezug}
      </button>
      {fehlt && <span role="status" className="ml-2 text-xs text-muted-foreground">{NOTIZ_FEHLT}</span>}
    </>
  )
}

/** Eine App ohne diesen Kanal lehnt ab; dann bleibt das Bild, wo sie es hingelegt hat. */
function lageMelden(path: string, lage: AnsichtLage | { lage: 'weg' }): void {
  window.ipc?.invoke('konzept:gezeichnetLage', { path, ...lage }).catch(() => {})
}

export function KonzeptLesefassung({
  html,
  path,
  active = true,
}: {
  html: string
  path?: string
  /** Vorn sichtbar? Bereitgehaltene Ansichten (Zwischenspeicher) bleiben eingehängt, sind aber nicht vorn. */
  active?: boolean
}) {
  const [hinweis, setHinweis] = useState<string | null>(null)
  const flaecheRef = useRef<HTMLDivElement | null>(null)
  /** Nur die Antwort auf den letzten Auftrag zählt (schnell hin und her geklickt). */
  const auftragRef = useRef(0)
  // Nur Pfad und Fläche gehen hinaus; die voice-App liest die Datei selbst und zeigt sie abgeschottet genau hier.
  const zeichnen = (vonHand: boolean) => {
    if (!path || !window.ipc) return
    if (vonHand) setHinweis(ZEICHNEN_HINWEIS.laeuft)
    const auftrag = ++auftragRef.current
    const lage = flaecheRef.current ? ansichtLageMessen(flaecheRef.current) : null
    window.ipc
      .invoke('konzept:gezeichnetZeigen', { path, ...(lage?.lage === 'sichtbar' ? { flaeche: lage.flaeche } : {}) })
      .then((r) => {
        if (auftrag !== auftragRef.current) return
        setHinweis(r.gezeigt || !vonHand ? null : ZEICHNEN_HINWEIS.eigenesFenster)
      })
      .catch(() => {
        if (auftrag === auftragRef.current) setHinweis(ZEICHNEN_HINWEIS.fehler)
      })
    // Ohne Fläche läge das Bild über allem: gerade verdeckt heißt, es wartet, bis der Platz frei ist.
    if (lage?.lage === 'verdeckt') lageMelden(path, lage)
  }
  // Konzept vorn: gleich gezeichnet zeigen — beim Öffnen und jedes Mal, wenn ein bereitgehaltenes
  // Konzept wieder nach vorn kommt (sonst bliebe das zuletzt gezeichnete stehen). Im Hintergrund nie;
  // zurück zur Lesefassung bleibt hier.
  useEffect(() => {
    if (!active) return
    setHinweis(null)
    zeichnen(false)
    // Nicht mehr vorn (anderes Konzept, andere Ansicht): das Bild muss weg, auch wenn es noch lädt.
    return () => {
      if (path) lageMelden(path, { lage: 'weg' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, active])
  // Solange vorn: das Bild zieht mit, wenn Menü, Chat oder Fenster ihre Größe ändern. Ist gerade nichts gezeichnet
  // (Lesefassung gewählt), ändert die Meldung in der App nichts.
  useEffect(() => {
    if (!active || !path || !flaecheRef.current) return
    return ansichtLageBeobachten(flaecheRef.current, (lage) => lageMelden(path, lage))
  }, [path, active])
  const knoten = useMemo(() => lesefassung(html), [html])
  const daten = useMemo(() => konzept.readKonzept(html).daten, [html])
  const bezuege = (daten?.bezuege ?? []).filter((b): b is string => typeof b === 'string')
  return (
    <div ref={flaecheRef} className="absolute inset-0 overflow-auto bg-background" data-testid="konzept-lesefassung">
      <div className="sticky top-0 flex flex-wrap items-center gap-2 border-b border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
        <span>Lesefassung: Skripte und Gestaltung des Konzepts sind hier aus, Links nur als Text.</span>
        {path && (
          <span className="inline-flex shrink-0 overflow-hidden rounded-md border border-border" role="group" aria-label="Ansicht">
            <button
              type="button"
              onClick={() => zeichnen(true)}
              aria-pressed={false}
              data-testid="konzept-gezeichnet"
              className="bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Gezeichnet
            </button>
            <button type="button" aria-pressed={true} disabled className="bg-background px-3 py-1 text-xs font-semibold text-foreground">
              Lesefassung
            </button>
          </span>
        )}
        {hinweis && <span role="status">{hinweis}</span>}
      </div>
      <div className="mx-auto max-w-3xl px-4 py-3 text-sm leading-relaxed text-foreground">
        {zeichne(knoten)}
        {daten?.video && <VideoDaten video={daten.video} />}
        {bezuege.length > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <h2 className="mb-1 text-sm font-semibold">Bezüge</h2>
            <ul className="list-disc pl-6">
              {bezuege.map((b, i) => (
                <li key={i}><Bezug bezug={b} /></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
