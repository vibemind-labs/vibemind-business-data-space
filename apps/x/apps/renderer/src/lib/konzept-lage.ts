import { hasBlockingOverlay } from './blocking-overlay'

/** Bildpunkte der Ansicht, ohne Zoom der Seite. */
export interface KonzeptFlaeche {
  x: number
  y: number
  width: number
  height: number
}

/** Wo das gezeichnete Konzept liegen soll; `verdeckt` = etwas liegt darüber oder es ist kein Platz da. */
export type KonzeptLage =
  | { lage: 'sichtbar'; flaeche: KonzeptFlaeche }
  | { lage: 'verdeckt' }

/**
 * Misst die Fläche von `el`. Chat-Spalte und Dock können darüber liegen, ohne sie zu verkleinern; so weit wird sie
 * beschnitten. Das Seitenmaß ist mit dem Zoom verrechnet, die Ansicht der voice-App nicht: daher umrechnen.
 */
export function konzeptLageMessen(el: HTMLElement): KonzeptLage {
  const doc = el.ownerDocument
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0 || hasBlockingOverlay(doc, rect)) return { lage: 'verdeckt' }
  const chat = doc.querySelector<HTMLElement>('[data-chat-sidebar-root]')?.getBoundingClientRect()
  const dock = doc.querySelector<HTMLElement>('[data-assistant-dock]')?.getBoundingClientRect()
  const rechts = chat && chat.width > 0 ? Math.min(rect.right, chat.left) : rect.right
  const unten = dock && dock.height > 0 ? Math.min(rect.bottom, dock.top) : rect.bottom
  const zoom = Math.max(window.electronUtils?.getZoomFactor() ?? 1, 0.01)
  const x = Math.ceil(rect.left * zoom)
  const y = Math.ceil(rect.top * zoom)
  const width = Math.floor(rechts * zoom) - x
  const height = Math.floor(unten * zoom) - y
  if (width <= 0 || height <= 0) return { lage: 'verdeckt' }
  return { lage: 'sichtbar', flaeche: { x, y, width, height } }
}

/** Meldet die Lage von `el` sofort und bei jeder Änderung (höchstens einmal je Bild). Gibt das Ende zurück. */
export function konzeptLageBeobachten(el: HTMLElement, melde: (lage: KonzeptLage) => void): () => void {
  const doc = el.ownerDocument
  let zuletzt = ''
  let raf: number | null = null
  const pruefen = () => {
    const lage = konzeptLageMessen(el)
    const text = JSON.stringify(lage)
    if (text === zuletzt) return
    zuletzt = text
    melde(lage)
  }
  const planen = () => {
    if (raf !== null) return
    raf = requestAnimationFrame(() => {
      raf = null
      pruefen()
    })
  }
  const groesse = new ResizeObserver(planen)
  for (const ziel of [el, doc.querySelector('[data-chat-sidebar-root]'), doc.documentElement]) {
    if (ziel) groesse.observe(ziel)
  }
  // Fenster und Menüs kommen und gehen am Ende von <body>, der Chat klappt per Stil oder Einhängen auf.
  const aufbau = new MutationObserver(planen)
  aufbau.observe(doc.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-state', 'style', 'hidden', 'aria-hidden', 'open'],
  })
  pruefen()
  return () => {
    if (raf !== null) cancelAnimationFrame(raf)
    groesse.disconnect()
    aufbau.disconnect()
  }
}
