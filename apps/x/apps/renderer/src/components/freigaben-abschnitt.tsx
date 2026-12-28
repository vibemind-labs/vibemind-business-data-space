import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useFreigaben } from '@/hooks/use-freigaben'
import { FREIGABEN_TEXT, seitText } from '@/lib/freigaben'

const LADEHINWEIS_NACH_MS = 1_000
/** So viele Zeilen stehen zugeklappt da, damit „Tasks“ in Sicht bleibt. Für eine einzige weitere lohnt kein Knopf. */
const ZEILEN_ZUERST = 5
const KNOPF =
  'ml-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors duration-100 hover:bg-foreground/[0.06] hover:text-foreground'

/** `ph-no-capture`: posthog-js erfasst sonst jeden Klick samt Text der Zeile, und dort stehen Namen aus Sales. */
function Rahmen({ anzahl, children }: { anzahl?: number; children: ReactNode }) {
  return (
    <section className="ph-no-capture">
      <div className="px-1 pb-1 text-[12px] font-medium text-muted-foreground">
        Wartet auf deine Freigabe{anzahl ? ` (${anzahl})` : ''}
      </div>
      {children}
    </section>
  )
}

function Satz({ children }: { children: ReactNode }) {
  return <p role="status" className="px-2 py-1.5 text-[13px] text-muted-foreground">{children}</p>
}

/** Beim Öffnen erst nach einer Sekunde, damit die Seite nicht springt, wenn nichts wartet. */
function Ladehinweis() {
  const [zeigen, setZeigen] = useState(false)
  useEffect(() => {
    const uhr = setTimeout(() => setZeigen(true), LADEHINWEIS_NACH_MS)
    return () => clearTimeout(uhr)
  }, [])
  return zeigen ? <Rahmen><Satz>{FREIGABEN_TEXT.laedt}</Satz></Rahmen> : null
}

/** Was in Sales auf Freigabe wartet. Entschieden wird nicht hier: eine Zeile öffnet das Blatt aus Sales. */
export function FreigabenAbschnitt({ onOeffnen }: { onOeffnen: (kennung: string) => void }) {
  const { liste, erneut } = useFreigaben()
  const [offen, setOffen] = useState(false)
  if (liste === null) return <Ladehinweis />
  if (liste.stand === 'andere-marke' || liste.stand === 'kein-zugang') return null
  if (liste.stand !== 'da') {
    return (
      <Rahmen>
        <Satz>{FREIGABEN_TEXT[liste.stand]}</Satz>
        {(liste.stand === 'nicht-erreichbar' || liste.stand === 'veraltet') && (
          <button
            type="button"
            onClick={erneut}
            className={KNOPF}
          >
            Erneut versuchen
          </button>
        )}
      </Rahmen>
    )
  }
  const { eintraege, gesamt, unvollstaendig, geholt } = liste
  if (eintraege.length === 0 && gesamt === 0 && !unvollstaendig) return null
  const klappbar = eintraege.length > ZEILEN_ZUERST + 1
  const verdeckt = klappbar && !offen ? eintraege.slice(ZEILEN_ZUERST) : []
  const gescheitert = verdeckt.filter((e) => e.gescheitert).length
  const nurInSales = gesamt - eintraege.length
  return (
    <Rahmen anzahl={gesamt}>
      {eintraege.slice(0, eintraege.length - verdeckt.length).map((e) => {
        const text = `${e.art} · ${e.titel}`
        return (
          <button
            key={e.kennung}
            type="button"
            title={text}
            onClick={() => onOeffnen(e.kennung)}
            className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 hover:bg-foreground/[0.045]"
          >
            <span className="min-w-0 flex-1 truncate text-sm">{text}</span>
            <span className={`shrink-0 text-xs ${e.gescheitert ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
              {e.gescheitert ? 'gescheitert' : seitText(e.seit, geholt)}
            </span>
            <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
          </button>
        )
      })}
      {klappbar && (
        <button type="button" aria-expanded={offen} onClick={() => setOffen(!offen)} className={KNOPF}>
          {offen ? 'Weniger zeigen' : `${verdeckt.length} weitere zeigen${gescheitert > 0 ? `, ${gescheitert} gescheitert` : ''}`}
        </button>
      )}
      {verdeckt.length === 0 && nurInSales > 0 && (
        <p className="px-2 py-1 text-[13px] text-muted-foreground">und noch {nurInSales} weitere in Sales</p>
      )}
      {unvollstaendig && <Satz>Die Liste ist gerade nicht vollständig.</Satz>}
    </Rahmen>
  )
}
