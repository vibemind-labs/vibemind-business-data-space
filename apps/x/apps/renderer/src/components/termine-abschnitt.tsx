import type { ReactNode } from 'react'
import type { ipc } from '@x/shared'
import { Calendar, ChevronRight } from 'lucide-react'
import { useSalesListe, type ListenAnschluss } from '@/hooks/use-sales-liste'
import { KALENDER_ENABLED } from '@/lib/feature-flags'
import { TERMINE_TEXT, TERMIN_STAND_TEXT, beginnText, letzterTagText, nachTagen } from '@/lib/termine'

const TERMINE: ListenAnschluss<ipc.TerminEintrag> = {
  holen: () => window.ipc.invoke('meetings:termine', null),
  standHoeren: (melde) => window.ipc.on('meetings:stand', (e) => melde(e.stand)),
}

function Satz({ children }: { children: ReactNode }) {
  return <p role="status" className="py-1.5 text-sm text-muted-foreground">{children}</p>
}

function Knopf({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-1 inline-flex items-center rounded-md border border-border bg-background px-3 py-1 text-sm font-medium text-foreground transition-colors hover:bg-accent"
    >
      {children}
    </button>
  )
}

function Zeile({ termin, geholt, onOeffnen }: { termin: ipc.TerminEintrag; geholt: number; onOeffnen: (kennung: string) => void }) {
  return (
    <button
      type="button"
      title={termin.titel}
      onClick={() => onOeffnen(termin.kennung)}
      className="group flex w-full items-center gap-3 border-b border-border/50 px-4 py-2.5 text-left transition-colors duration-100 last:border-b-0 hover:bg-muted/20"
    >
      <span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground">{beginnText(termin.beginn, geholt)}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{termin.titel}</span>
      <span
        className={`flex shrink-0 items-center gap-1.5 text-xs ${termin.stand === 'pruefen' ? 'font-medium text-amber-700 dark:text-amber-500' : 'text-muted-foreground'}`}
      >
        {termin.stand === 'laeuft' && <span aria-hidden className="size-1.5 rounded-full bg-red-600 dark:bg-red-500" />}
        {TERMIN_STAND_TEXT[termin.stand]}
      </span>
      <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
    </button>
  )
}

interface TermineAbschnittProps {
  onOeffnen: (kennung: string) => void
  onOpenKalender?: () => void
}

function Inhalt({ onOeffnen, onOpenKalender }: TermineAbschnittProps) {
  const { liste, erneut } = useSalesListe(TERMINE)
  if (liste === null) return <Satz>{TERMINE_TEXT.laedt}</Satz>
  const { stand, eintraege, gesamt, geholt } = liste
  if (stand !== 'da') {
    return (
      <>
        <Satz>{TERMINE_TEXT[stand]}</Satz>
        {(stand === 'nicht-erreichbar' || stand === 'veraltet') && <Knopf onClick={erneut}>Erneut versuchen</Knopf>}
      </>
    )
  }
  const unvollstaendig = liste.unvollstaendig || gesamt > eintraege.length
  if (eintraege.length === 0 && !unvollstaendig) {
    return (
      <>
        {/* Der Punkt des Datums ist zugleich der des Satzes. */}
        <Satz>Keine Termine mit Kunden oder Lernenden bis {letzterTagText(geholt)}</Satz>
        {KALENDER_ENABLED && <Knopf onClick={onOpenKalender}>Kalender öffnen</Knopf>}
      </>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {nachTagen(eintraege, geholt).map(({ tag, eintraege: termine }) => (
        <div key={tag}>
          <h4 className="pb-1.5 text-[13px] font-medium text-muted-foreground">{tag}</h4>
          <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
            {termine.map((t) => <Zeile key={t.kennung} termin={t} geholt={geholt} onOeffnen={onOeffnen} />)}
          </div>
        </div>
      ))}
      {unvollstaendig && <Satz>Die Liste ist gerade nicht vollständig.</Satz>}
    </div>
  )
}

/**
 * Die kommenden Termine aus Sales mit dem Stand des Bots. Gesteuert wird nicht hier: eine Zeile öffnet das Blatt aus Sales.
 * `ph-no-capture`: posthog-js erfasst sonst jeden Klick samt Text der Zeile, und in Titeln stehen Namen.
 */
export function TermineAbschnitt(props: TermineAbschnittProps) {
  return (
    <section className="ph-no-capture border-b border-border/60 pb-6 pt-5">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Calendar aria-hidden className="size-4 text-muted-foreground" />
        Kommende Termine
      </h3>
      <Inhalt {...props} />
    </section>
  )
}
