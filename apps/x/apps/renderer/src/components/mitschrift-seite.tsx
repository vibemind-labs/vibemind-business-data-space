import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MitschriftBlatt, type MitschriftBlattSeite } from '@/components/mitschrift-blatt'
import { MitschriftKopf } from '@/components/mitschrift-kopf'
import { istMitschrift } from '@/lib/erzeugte-seite'
import { anmerkungOeffnen, mitschriftAus } from '@/lib/mitschriften'
import { toast } from '@/lib/toast'

interface MitschriftSeiteProps {
  frontmatter: string | null
  /** Der Editor zeigt gerade eine frühere Fassung. */
  historie: boolean
  onOeffnen: (pfad: string) => void
  children: ReactNode
}

/**
 * Rahmen um den Editor einer Notiz. Bei einer Mitschrift aus Sales kommt ihre Zeile dazu, und das Blatt mit Bericht oder
 * Handbuch nimmt auf Wunsch den Platz der Notiz ein. Jede andere Notiz bleibt, wie sie ist.
 */
export function MitschriftSeite({ frontmatter, historie, onOeffnen, children }: MitschriftSeiteProps) {
  const zeigen = !historie && istMitschrift(frontmatter)
  const mitschrift = zeigen ? mitschriftAus(frontmatter) : null
  const [blatt, setBlatt] = useState<{ seite: MitschriftBlattSeite; kennung: string } | null>(null)
  // Das Blatt gehört zu der Mitschrift, bei der es aufging; steht hier etwas anderes, ist es zu und geht nicht von selbst auf.
  const gilt = blatt !== null && blatt.kennung === mitschrift?.kennung
  if (blatt !== null && !gilt) setBlatt(null)

  const daRef = useRef(false)
  useEffect(() => {
    daRef.current = true
    return () => { daRef.current = false }
  }, [])

  const anmerkung = async () => {
    if (!mitschrift) return
    try {
      const pfad = await anmerkungOeffnen(mitschrift)
      if (daRef.current) onOeffnen(pfad)
    } catch {
      toast('Die Anmerkung ließ sich nicht öffnen.', 'error')
    }
  }

  return (
    <>
      {gilt && <MitschriftBlatt seite={blatt.seite} kennung={blatt.kennung} onZurueck={() => setBlatt(null)} />}
      {zeigen && !gilt && (
        <MitschriftKopf
          mitschrift={mitschrift}
          onSeite={(seite) => { if (mitschrift) setBlatt({ seite, kennung: mitschrift.kennung }) }}
          onAnmerkung={() => { void anmerkung() }}
        />
      )}
      {/* Der Editor bleibt eingehängt: wer zurückkommt, liest an derselben Stelle weiter. */}
      <div className={gilt ? 'hidden' : 'contents'}>{children}</div>
    </>
  )
}
