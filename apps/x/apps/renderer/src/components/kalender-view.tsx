import { useEffect, useRef, useState } from 'react'
import type { flags } from '@x/shared'
import { Button } from '@/components/ui/button'
import { ansichtLageBeobachten } from '@/lib/ansicht-lage'

/** Der Satz in der Fläche je Meldung der voice-App; `null` = das Kalenderblatt liegt darüber, kein Hinweis. */
export const KALENDER_TEXT = {
  laedt: 'Kalender wird geladen …',
  da: null,
  'andere-marke': 'Für diese Marke gibt es keinen Sales-Kalender',
  'kein-zugang': 'Kein Zugang zu Sales',
  anmelden: 'Bitte in Sales anmelden',
  'nicht-erreichbar': 'Sales ist nicht erreichbar',
  veraltet: 'Dieses Sales kann den Kalender hier noch nicht zeigen',
} as const satisfies Record<flags.KalenderStand, string | null>

/** Eine App ohne diesen Kanal lehnt ab; den Satz dazu zeigt dann schon die Antwort auf `kalender:lage`. */
function aktionMelden(aktion: 'in-sales' | 'erneut'): void {
  window.ipc.invoke('kalender:aktion', { aktion }).catch(() => {})
}

/**
 * Hält nur den Platz frei und meldet, wo er liegt: den Kalender aus Sales legt die voice-App als eigenes Blatt
 * darüber. Liegt dort nichts, steht an seiner Stelle ein Satz.
 */
export function KalenderView() {
  const [stand, setStand] = useState<flags.KalenderStand>('laedt')
  const flaecheRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const flaeche = flaecheRef.current
    if (!flaeche) return
    let vorbei = false
    const nichtErreichbar = () => {
      if (!vorbei) setStand('nicht-erreichbar')
    }
    // Erst zuhören, dann melden: die App antwortet auf die erste Lage gleich mit einem Stand.
    const abmelden = window.ipc.on('kalender:stand', (e) => setStand(e.stand))
    const beenden = ansichtLageBeobachten(flaeche, (lage) => {
      window.ipc
        .invoke('kalender:lage', lage)
        .then((r) => {
          if (!r.ok) nichtErreichbar()
        })
        .catch(nichtErreichbar)
    })
    return () => {
      vorbei = true
      // Erst das Beobachten beenden, sonst legte eine späte Lage das Blatt nach „weg" wieder hin.
      beenden()
      window.ipc.invoke('kalender:lage', { lage: 'weg' }).catch(() => {})
      abmelden()
    }
  }, [])

  const satz = KALENDER_TEXT[stand]
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#f8f8f9] dark:bg-[#0b0b0d]">
      <div className="flex shrink-0 items-center justify-between gap-4 px-[30px] pt-[34px] pb-5">
        <h2 className="text-[24px] font-[650] tracking-[-0.02em] text-[#0d0e11] dark:text-[#f4f5f7]">Kalender</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => aktionMelden('in-sales')}>
          In Sales öffnen
        </Button>
      </div>
      <div
        ref={flaecheRef}
        data-testid="kalender-flaeche"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-8 text-center"
      >
        {satz !== null && (
          <p role="status" className="text-sm text-muted-foreground">
            {satz}
          </p>
        )}
        {(stand === 'nicht-erreichbar' || stand === 'veraltet') && (
          <Button type="button" size="sm" variant="outline" onClick={() => aktionMelden('erneut')}>
            Erneut versuchen
          </Button>
        )}
      </div>
    </div>
  )
}
