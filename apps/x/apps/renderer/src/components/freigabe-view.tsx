import { useMemo } from 'react'
import { SalesBlatt, type BlattAnschluss } from '@/components/sales-blatt'
import { FREIGABEN_TEXT } from '@/lib/freigaben'

/** Im Blatt kann der Abbruch mitten in eine Entscheidung fallen; ob sie ankam, weiß nur die Liste. */
const BLATT_TEXT = {
  ...FREIGABEN_TEXT,
  'nicht-erreichbar':
    'Sales ist nicht erreichbar. Hast du gerade etwas entschieden? Dann sieh unter „Todos“ nach, ob es noch wartet, bevor du es noch einmal tust.',
}

const NICHT_MEHR_DA = 'Diese Freigabe ist hier nicht mehr abrufbar. Unter „Todos“ steht die aktuelle Liste.'

const anschlussFuer = (kennung: string): BlattAnschluss => ({
  standHoeren: (melde) => window.ipc.on('freigaben:stand', (e) => melde(e.stand)),
  lageMelden: (lage) => window.ipc.invoke('freigaben:lage', { kennung, ...lage }),
  aktionMelden: (aktion) => window.ipc.invoke('freigaben:aktion', { aktion }),
})

/** Eine Freigabe im Blatt aus Sales. Rowboat kennt nur ihre Kennung; entschieden wird mit den Knöpfen von Sales. */
export function FreigabeView({ kennung, onZurueck }: { kennung: string; onZurueck: () => void }) {
  const anschluss = useMemo(() => anschlussFuer(kennung), [kennung])
  return (
    <SalesBlatt
      anschluss={anschluss}
      texte={BLATT_TEXT}
      abgelehnt={NICHT_MEHR_DA}
      kopf={
        <button
          type="button"
          onClick={onZurueck}
          className="-ml-2 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground transition-colors duration-100 hover:bg-foreground/[0.06] hover:text-foreground"
        >
          ‹ Todos
        </button>
      }
      testId="freigabe-flaeche"
    />
  )
}
