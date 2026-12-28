import type { flags } from '@x/shared'
import { SalesBlatt, type BlattAnschluss } from '@/components/sales-blatt'

/** Der Satz in der Fläche je Meldung der voice-App; `null` = das Kalenderblatt liegt darüber, kein Hinweis. */
export const KALENDER_TEXT = {
  laedt: 'Kalender wird geladen …',
  da: null,
  'andere-marke': 'Für diese Marke gibt es keinen Sales-Kalender',
  'kein-zugang': 'Kein Zugang zu Sales',
  anmelden: 'Bitte in Sales anmelden',
  'nicht-erreichbar': 'Sales ist nicht erreichbar',
  veraltet: 'Dieses Sales kann den Kalender hier noch nicht zeigen',
} as const satisfies Record<flags.KalenderStand, string | null>

const KALENDER: BlattAnschluss = {
  standHoeren: (melde) => window.ipc.on('kalender:stand', (e) => melde(e.stand)),
  lageMelden: (lage) => window.ipc.invoke('kalender:lage', lage),
  aktionMelden: (aktion) => window.ipc.invoke('kalender:aktion', { aktion }),
}

/** Der Kalender aus Sales, als Blatt der voice-App über dem Inhaltsbereich. */
export function KalenderView() {
  return (
    <SalesBlatt
      anschluss={KALENDER}
      texte={KALENDER_TEXT}
      kopf={<h2 className="text-[24px] font-[650] tracking-[-0.02em] text-[#0d0e11] dark:text-[#f4f5f7]">Kalender</h2>}
      testId="kalender-flaeche"
    />
  )
}
