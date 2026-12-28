import { useCallback, useEffect, useRef, useState } from 'react'
import type { ipc } from '@x/shared'

type Antwort = ipc.IPCChannels['freigaben:liste']['res']
/** Die Antwort der voice-App und wann sie kam (für „seit 5 Min.“). */
export type FreigabenListe = Antwort & { geholt: number }

const TAKT_MS = 60_000
const ohneListe = (stand: Antwort['stand']): Antwort => ({ stand, eintraege: [], gesamt: 0, unvollstaendig: false })

/**
 * Was in Sales auf Freigabe wartet: geholt beim Öffnen der Seite, bei Fokus des Fensters und jede Minute, solange die
 * Seite zu sehen ist, und sobald die voice-App meldet, dass sich Marke oder Zugang geändert haben. `null` = noch keine
 * Antwort. Die Einträge bleiben hier: nicht speichern, nicht protokollieren.
 */
export function useFreigaben(): { liste: FreigabenListe | null; erneut: () => void } {
  const [liste, setListe] = useState<FreigabenListe | null>(null)
  // Über das Ausblenden der Seite hinaus: auch danach nie zwei Anfragen zugleich.
  const laufend = useRef<Promise<void> | null>(null)
  const verwerfenRef = useRef<() => void>(() => {})

  useEffect(() => {
    let vorbei = false
    // Zählt, wie oft die Liste verworfen wurde: eine Antwort von davor gilt nicht mehr.
    let runde = 0
    const holen = () => {
      if (vorbei || laufend.current || document.visibilityState === 'hidden') return
      const gefragtIn = runde
      laufend.current = window.ipc
        .invoke('freigaben:liste', null)
        .catch(() => ohneListe('nicht-erreichbar'))
        .then((antwort) => {
          laufend.current = null
          if (!vorbei && gefragtIn === runde) setListe({ ...antwort, geholt: Date.now() })
        })
    }
    // Eine laufende Anfrage kennt den neuen Stand womöglich nicht: abwarten, dann neu fragen.
    const neuHolen = () => {
      if (laufend.current) void laufend.current.then(holen)
      else holen()
    }
    const verwerfen = () => {
      runde += 1
      setListe({ ...ohneListe('laedt'), geholt: Date.now() })
      neuHolen()
    }
    verwerfenRef.current = verwerfen
    // `laedt` heißt hier: Marke oder Zugang haben sich geändert. Alle anderen Wörter gelten dem Blatt.
    const abmelden = window.ipc.on('freigaben:stand', (e) => {
      if (e.stand === 'laedt') verwerfen()
    })
    neuHolen()
    const takt = setInterval(holen, TAKT_MS)
    window.addEventListener('focus', holen)
    document.addEventListener('visibilitychange', holen)
    return () => {
      vorbei = true
      abmelden()
      clearInterval(takt)
      window.removeEventListener('focus', holen)
      document.removeEventListener('visibilitychange', holen)
      // Wer zurückkommt, soll nichts Erledigtes sehen.
      setListe(null)
    }
  }, [])

  const erneut = useCallback(() => verwerfenRef.current(), [])
  return { liste, erneut }
}
