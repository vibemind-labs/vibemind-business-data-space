type Props = {
  /** Wer die Seite schreibt (Wert von `erzeugt_von` im Kopf). */
  erzeuger: string
  freigegeben: boolean
  onFreigeben: () => void
}

/** Zeile über einer erzeugten Seite: nur Anzeige, Bearbeiten erst auf Knopfdruck. */
export function ErzeugteSeiteHinweis({ erzeuger, freigegeben, onFreigeben }: Props) {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-3 border-b border-border bg-muted/40 px-4 py-1.5 text-[13px] text-muted-foreground"
    >
      {freigegeben ? (
        <span className="min-w-0 flex-1">
          Bearbeiten ist frei. Sobald du etwas änderst, gilt die Seite als von Hand geändert und wird
          nicht mehr automatisch aktualisiert.
        </span>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            Diese Seite wird automatisch erzeugt ({erzeuger}) und hier nur angezeigt. Rowboat
            speichert sie nicht.
          </span>
          <button
            type="button"
            onClick={onFreigeben}
            className="shrink-0 rounded-md border border-border px-2 py-0.5 text-[12px] text-foreground transition-colors hover:bg-foreground/[0.045]"
          >
            Trotzdem bearbeiten
          </button>
        </>
      )}
    </div>
  )
}
