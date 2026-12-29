import { useMemo } from 'react'
import type { flags, ipc } from '@x/shared'
import { SalesBlatt, type BlattAnschluss } from '@/components/sales-blatt'

export type MitschriftBlattSeite = Exclude<ipc.IPCChannels['meetings:lage']['req']['seite'], 'termin'>

const TEXT = {
  da: null,
  'andere-marke': 'Diese Mitschrift gehört zu einer anderen Marke',
  'kein-zugang': 'Kein Zugang zu Sales',
  anmelden: 'Bitte in Sales anmelden',
  'nicht-erreichbar': 'Sales ist nicht erreichbar',
  veraltet: 'Dieses Sales kann Mitschriften hier noch nicht zeigen',
} as const satisfies Record<Exclude<flags.KalenderStand, 'laedt'>, string | null>

const TEXTE: Record<MitschriftBlattSeite, Record<flags.KalenderStand, string | null>> = {
  bericht: { ...TEXT, laedt: 'Bericht wird geladen …' },
  handbuch: { ...TEXT, laedt: 'Handbuch wird geladen …' },
}

interface MitschriftBlattProps {
  seite: MitschriftBlattSeite
  kennung: string
  onZurueck: () => void
}

function Blatt({ seite, kennung, onZurueck }: MitschriftBlattProps) {
  const anschluss = useMemo<BlattAnschluss>(() => ({
    standHoeren: (melde) => window.ipc.on('meetings:stand', (e) => melde(e.stand)),
    lageMelden: (lage) => window.ipc.invoke('meetings:lage', { seite, kennung, ...lage }),
    aktionMelden: (aktion) => window.ipc.invoke('meetings:aktion', { aktion }),
  }), [seite, kennung])
  return (
    <SalesBlatt
      anschluss={anschluss}
      texte={TEXTE[seite]}
      abgelehnt="Diese Seite ist hier nicht mehr abrufbar."
      kopf={
        <button
          type="button"
          onClick={onZurueck}
          className="-ml-2 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground transition-colors duration-100 hover:bg-foreground/[0.06] hover:text-foreground"
        >
          ‹ Mitschrift
        </button>
      }
      testId="mitschrift-flaeche"
    />
  )
}

/** Bericht oder Handbuch einer Mitschrift im Blatt aus Sales. Rowboat kennt nur Seite und Kennung. */
export function MitschriftBlatt(props: MitschriftBlattProps) {
  // Eine andere Seite oder Kennung ist ein neues Blatt: das vorige meldet „weg“ und danach nichts mehr, und sein
  // letzter Zustand steht nicht im neuen.
  return <Blatt key={`${props.seite}/${props.kennung}`} {...props} />
}
