import { useEffect, useState } from 'react'
import { KeepAliveSection } from '@/components/keep-alive-section'
import { MeetingsView, type MeetingsViewProps } from '@/components/meetings-view'
import { TerminBlatt } from '@/components/termin-blatt'
import { MEETINGS_ENABLED } from '@/lib/feature-flags'

type MeetingsSeiteProps = Omit<MeetingsViewProps, 'onTerminOeffnen'> & {
  /** Wie oft „Meetings“ aufgerufen wurde, gleich auf welchem Weg. Jeder Aufruf führt vom Blatt zurück zur Liste. */
  meetingsRufe?: number
}

function MitTerminen({ meetingsRufe = 0, ...props }: MeetingsSeiteProps) {
  // Das Blatt gilt nur bis zum nächsten Aufruf von „Meetings“; darum steht dabei, bei welchem Stand es aufging.
  const [blatt, setBlatt] = useState<{ kennung: string; rufe: number } | null>(null)
  const kennung = blatt?.rufe === meetingsRufe ? blatt.kennung : null
  // Räumt auch auf, wenn Rowboat den ganzen Bereich ausblendet: wer zurückkommt, sieht die Liste.
  useEffect(() => () => setBlatt(null), [])
  return (
    <>
      {/* Nur ausgeblendet: die Notizen bleiben geladen, die Terminliste ruht und holt beim Zurückkommen frisch. */}
      <KeepAliveSection visible={kennung === null}>
        <MeetingsView {...props} onTerminOeffnen={(k) => setBlatt({ kennung: k, rufe: meetingsRufe })} />
      </KeepAliveSection>
      {kennung !== null && <TerminBlatt kennung={kennung} onZurueck={() => setBlatt(null)} />}
    </>
  )
}

/** VibeMind: die Seite „Meetings“, mit dem Schalter der VibeMind-App dazu die Termine aus Sales und ihr Blatt. */
export function MeetingsSeite({ meetingsRufe, ...props }: MeetingsSeiteProps) {
  return MEETINGS_ENABLED ? <MitTerminen meetingsRufe={meetingsRufe} {...props} /> : <MeetingsView {...props} />
}
