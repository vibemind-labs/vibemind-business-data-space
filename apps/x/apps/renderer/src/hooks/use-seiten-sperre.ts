import { useCallback, useRef, useState } from 'react'
import { istMitschrift, istNurAnzeige } from '@/lib/erzeugte-seite'
import { istMitschriftPfad } from '@/lib/mitschriften'

/**
 * Merkt sich, welche erzeugten Seiten der Mensch in dieser Sitzung zum
 * Bearbeiten freigegeben hat, und sagt je Pfad, ob Rowboat die Seite nur
 * anzeigt. `nurAnzeige` liest den Stand bei jedem Aufruf neu – so gilt
 * eine Freigabe sofort, auch in Rückrufen, die vorher angelegt wurden.
 *
 * `kopfVon` liefert den Kopf (Frontmatter) einer Seite, null ohne Kopf,
 * undefined, solange er nicht gelesen ist, und soll über die
 * Laufzeit dieselbe Funktion bleiben (useCallback), damit auch
 * `nurAnzeige` dieselbe bleibt.
 */
export function useSeitenSperre(kopfVon: (pfad: string) => string | null | undefined) {
  const freigegebenRef = useRef<ReadonlySet<string>>(new Set())
  const [, setStand] = useState(0)

  const istFreigegeben = useCallback((pfad: string) => freigegebenRef.current.has(pfad), [])

  /**
   * Mitschriften aus Sales: keine Freigabe, und auch die Kopfdaten bleiben zu.
   * Solange der Kopf nicht gelesen ist, entscheidet der Ordner.
   */
  const immerGesperrt = useCallback((pfad: string) => {
    const kopf = kopfVon(pfad)
    return kopf === undefined ? istMitschriftPfad(pfad) : istMitschrift(kopf)
  }, [kopfVon])

  const nurAnzeige = useCallback(
    (pfad: string) => immerGesperrt(pfad) || istNurAnzeige(kopfVon(pfad) ?? null, freigegebenRef.current.has(pfad)),
    [immerGesperrt, kopfVon],
  )

  const freigeben = useCallback((pfad: string) => {
    if (immerGesperrt(pfad)) return
    if (freigegebenRef.current.has(pfad)) return
    freigegebenRef.current = new Set(freigegebenRef.current).add(pfad)
    setStand((n) => n + 1)
  }, [immerGesperrt])

  return { nurAnzeige, istFreigegeben, immerGesperrt, freigeben }
}
