import { useMemo } from 'react'
import { SalesBlatt, type BlattAnschluss } from '@/components/sales-blatt'
import { TERMINE_TEXT } from '@/lib/termine'

/** Im Blatt kann der Abbruch mitten in eine Pause oder Notbremse fallen; ob sie ankam, zeigt erst die neu geladene Seite. */
const BLATT_TEXT = {
  ...TERMINE_TEXT,
  laedt: 'Termin wird geladen …',
  'nicht-erreichbar':
    'Sales ist nicht erreichbar. Hast du gerade Pause, Weiter oder Notbremse gedrückt? Dann ist unklar, ob es ankam. Sieh mit „Erneut versuchen“ nach oder nimm den Bot im Meeting selbst heraus.',
}

const NICHT_MEHR_DA = 'Dieser Termin steht nicht mehr in der Liste. Unter „Meetings“ siehst du den aktuellen Stand.'

const anschlussFuer = (kennung: string): BlattAnschluss => ({
  standHoeren: (melde) => window.ipc.on('meetings:stand', (e) => melde(e.stand)),
  lageMelden: (lage) => window.ipc.invoke('meetings:lage', { seite: 'termin', kennung, ...lage }),
  aktionMelden: (aktion) => window.ipc.invoke('meetings:aktion', { aktion }),
})

/** Akte oder Steuerseite eines Termins im Blatt aus Sales. Rowboat kennt nur die Kennung und steuert den Bot nie selbst. */
export function TerminBlatt({ kennung, onZurueck }: { kennung: string; onZurueck: () => void }) {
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
          ‹ Meetings
        </button>
      }
      testId="termin-flaeche"
    />
  )
}
