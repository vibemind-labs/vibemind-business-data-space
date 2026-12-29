import { useCallback, useRef, useState } from 'react'
import { istMitschrift, istNurAnzeige } from '@/lib/erzeugte-seite'

/**
 * Merkt sich, welche erzeugten Seiten der Mensch in dieser Sitzung zum
 * Bearbeiten freigegeben hat, und sagt je Pfad, ob Rowboat die Seite nur
 * anzeigt. `nurAnzeige` liest den Stand bei jedem Aufruf neu – so gilt
 * eine Freigabe sofort, auch in Rückrufen, die vorher angelegt wurden.
 *
 * `kopfVon` liefert den Kopf (Frontmatter) einer Seite und soll über die
 * Laufzeit dieselbe Funktion bleiben (useCallback), damit auch
 * `nurAnzeige` dieselbe bleibt.
 */
export function useSeitenSperre(kopfVon: (pfad: string) => string | null) {
  const freigegebenRef = useRef<ReadonlySet<string>>(new Set())
  const [, setStand] = useState(0)

  const istFreigegeben = useCallback((pfad: string) => freigegebenRef.current.has(pfad), [])

  const nurAnzeige = useCallback(
    (pfad: string) => istNurAnzeige(kopfVon(pfad), freigegebenRef.current.has(pfad)),
    [kopfVon],
  )

  /** Mitschriften aus Sales: keine Freigabe, und auch die Kopfdaten bleiben zu. */
  const immerGesperrt = useCallback((pfad: string) => istMitschrift(kopfVon(pfad)), [kopfVon])

  const freigeben = useCallback((pfad: string) => {
    if (immerGesperrt(pfad)) return
    if (freigegebenRef.current.has(pfad)) return
    freigegebenRef.current = new Set(freigegebenRef.current).add(pfad)
    setStand((n) => n + 1)
  }, [immerGesperrt])

  return { nurAnzeige, istFreigegeben, immerGesperrt, freigeben }
}
