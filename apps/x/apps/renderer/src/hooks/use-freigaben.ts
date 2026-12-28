import { useCallback, useEffect, useRef, useState } from 'react'
import type { ipc } from '@x/shared'

type Antwort = ipc.IPCChannels['freigaben:liste']['res']
/** Die Antwort der voice-App und wann sie kam (für „seit 5 Min.“). */
export type FreigabenListe = Antwort & { geholt: number }

const TAKT_MS = 60_000
const ohneListe = (stand: Antwort['stand']): Antwort => ({ stand, eintraege: [], gesamt: 0, unvollstaendig: false })

/**
 * Was in Sales auf Freigabe wartet: geholt beim Öffnen der Seite, bei Fokus des Fensters und jede Minute, solange die
 * Seite zu sehen ist. `null` = noch keine Antwort. Die Einträge bleiben hier: nicht speichern, nicht protokollieren.
 */
export function useFreigaben(): { liste: FreigabenListe | null; erneut: () => void } {
  const [liste, setListe] = useState<FreigabenListe | null>(null)
  const [versuch, setVersuch] = useState(0)
  // Über das Ausblenden der Seite hinaus: auch danach nie zwei Anfragen zugleich.
  const laufend = useRef<Promise<void> | null>(null)

  useEffect(() => {
    let vorbei = false
    const holen = () => {
      if (vorbei || laufend.current || document.visibilityState === 'hidden') return
      laufend.current = window.ipc
        .invoke('freigaben:liste', null)
        .catch(() => ohneListe('nicht-erreichbar'))
        .then((antwort) => {
          laufend.current = null
          if (!vorbei) setListe({ ...antwort, geholt: Date.now() })
        })
    }
    // Eine Anfrage von vorhin kennt die letzte Entscheidung womöglich nicht: abwarten, dann neu fragen.
    if (laufend.current) void laufend.current.then(holen)
    else holen()
    const takt = setInterval(holen, TAKT_MS)
    window.addEventListener('focus', holen)
    document.addEventListener('visibilitychange', holen)
    return () => {
      vorbei = true
      clearInterval(takt)
      window.removeEventListener('focus', holen)
      document.removeEventListener('visibilitychange', holen)
      // Wer zurückkommt, soll nichts Erledigtes sehen. Nach „Erneut versuchen“ bleibt der Ladehinweis stehen.
      setListe((alt) => (alt?.stand === 'laedt' ? alt : null))
    }
  }, [versuch])

  const erneut = useCallback(() => {
    setListe({ ...ohneListe('laedt'), geholt: Date.now() })
    setVersuch((n) => n + 1)
  }, [])
  return { liste, erneut }
}
