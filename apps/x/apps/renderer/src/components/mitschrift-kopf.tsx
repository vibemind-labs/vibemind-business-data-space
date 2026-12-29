import type { ReactNode } from 'react'
import type { MitschriftBlattSeite } from '@/components/mitschrift-blatt'
import { MEETINGS_ENABLED } from '@/lib/feature-flags'
import type { Mitschrift } from '@/lib/mitschriften'

function Knopf({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 rounded-md border border-border px-2 py-0.5 text-[12px] text-foreground transition-colors hover:bg-foreground/[0.045]"
    >
      {children}
    </button>
  )
}

interface MitschriftKopfProps {
  /** null, wenn der Kopf der Notiz keine gültige Kennung nennt: dann gibt es nichts zu öffnen. */
  mitschrift: Mitschrift | null
  onSeite: (seite: MitschriftBlattSeite) => void
  onAnmerkung: () => void
}

/** Zeile über einer Mitschrift. Anders als bei den übrigen erzeugten Seiten lässt sie sich nicht zum Bearbeiten freigeben. */
export function MitschriftKopf({ mitschrift, onSeite, onAnmerkung }: MitschriftKopfProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-muted/40 px-4 py-1.5 text-[13px] text-muted-foreground">
      <span role="status" className="min-w-0 flex-1">
        Mitschrift aus Sales, hier nur zum Lesen.
      </span>
      {MEETINGS_ENABLED && mitschrift && (
        <>
          <Knopf onClick={() => onSeite('bericht')}>Bericht öffnen</Knopf>
          {mitschrift.handbuch && <Knopf onClick={() => onSeite('handbuch')}>Handbuch öffnen</Knopf>}
          <Knopf onClick={onAnmerkung}>Anmerkung schreiben</Knopf>
        </>
      )}
    </div>
  )
}
