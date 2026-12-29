import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { flags } from '@x/shared'
import { Button } from '@/components/ui/button'
import { ansichtLageBeobachten, type AnsichtLage } from '@/lib/ansicht-lage'

type Aktion = 'in-sales' | 'erneut'

/** Die Kanäle eines Blattes. Über mehrere Zeichnungen dasselbe Objekt übergeben: ein neues öffnet das Blatt neu. */
export interface BlattAnschluss {
  standHoeren: (melde: (stand: flags.KalenderStand) => void) => () => void
  lageMelden: (lage: AnsichtLage | { lage: 'weg' }) => Promise<{ ok: boolean }>
  aktionMelden: (aktion: Aktion) => Promise<{ ok: boolean }>
}

interface SalesBlattProps {
  anschluss: BlattAnschluss
  /** Der Satz in der Fläche je Meldung der voice-App; `null` = das Blatt liegt darüber, kein Hinweis. */
  texte: Record<flags.KalenderStand, string | null>
  /**
   * Satz, wenn die App dieses Blatt nicht öffnet (ok false); ein schon gemeldetes Hindernis sagt mehr und bleibt stehen.
   * Ohne ihn gilt die Ablehnung als „nicht erreichbar“.
   */
  abgelehnt?: string
  /** Links in der Kopfzeile, neben „In Sales öffnen“. */
  kopf: ReactNode
  testId: string
}

/**
 * Hält nur den Platz frei und meldet, wo er liegt: das Blatt aus Sales legt die voice-App als eigene Ansicht darüber.
 * Liegt dort nichts, steht an seiner Stelle ein Satz.
 */
export function SalesBlatt({ anschluss, texte, abgelehnt, kopf, testId }: SalesBlattProps) {
  const [stand, setStand] = useState<flags.KalenderStand | 'abgelehnt'>('laedt')
  const flaecheRef = useRef<HTMLDivElement | null>(null)
  const eigenerSatz = abgelehnt !== undefined

  useEffect(() => {
    const flaeche = flaecheRef.current
    if (!flaeche) return
    let vorbei = false
    // Erst zuhören, dann melden: die App antwortet auf die erste Lage gleich mit einem Stand.
    const abmelden = anschluss.standHoeren(setStand)
    const beenden = ansichtLageBeobachten(flaeche, (lage) => {
      anschluss
        .lageMelden(lage)
        .then((r) => {
          if (r.ok || vorbei) return
          if (!eigenerSatz) setStand('nicht-erreichbar')
          else setStand((bisher) => (bisher === 'laedt' || bisher === 'da' ? 'abgelehnt' : bisher))
        })
        .catch(() => {
          if (!vorbei) setStand('nicht-erreichbar')
        })
    })
    return () => {
      vorbei = true
      // Erst das Beobachten beenden, sonst legte eine späte Lage das Blatt nach „weg" wieder hin.
      beenden()
      anschluss.lageMelden({ lage: 'weg' }).catch(() => {})
      abmelden()
    }
  }, [anschluss, eigenerSatz])

  // Eine App ohne diesen Kanal lehnt ab; den Satz dazu zeigt dann schon die Antwort auf die Lage.
  const melden = (aktion: Aktion) => {
    anschluss.aktionMelden(aktion).catch(() => {})
  }

  const satz = stand === 'abgelehnt' ? abgelehnt : texte[stand]
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#f8f8f9] dark:bg-[#0b0b0d]">
      <div className="flex shrink-0 items-center justify-between gap-4 px-[30px] pt-[34px] pb-5">
        {kopf}
        <Button type="button" size="sm" variant="outline" onClick={() => melden('in-sales')}>
          In Sales öffnen
        </Button>
      </div>
      <div
        ref={flaecheRef}
        data-testid={testId}
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-8 text-center"
      >
        {satz && (
          <p role="status" className="max-w-prose text-sm text-muted-foreground">
            {satz}
          </p>
        )}
        {(stand === 'nicht-erreichbar' || stand === 'veraltet') && (
          <Button type="button" size="sm" variant="outline" onClick={() => melden('erneut')}>
            Erneut versuchen
          </Button>
        )}
      </div>
    </div>
  )
}
