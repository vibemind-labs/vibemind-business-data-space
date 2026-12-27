/**
 * Overlays that a native view (the browser pane, a drawn concept) would cover, because native views always
 * sit above the page. Shared by everything that places a native view over a part of the page.
 */
const BLOCKING_OVERLAY_SLOTS = new Set([
  'alert-dialog-content',
  'context-menu-content',
  'context-menu-sub-content',
  'dialog-content',
  'dropdown-menu-content',
  'dropdown-menu-sub-content',
  'hover-card-content',
  'popover-content',
  'select-content',
  'sheet-content',
  // The dock's ⌥Tab switcher and Chats/Spaces flyouts (custom overlays, not
  // Radix) — they stamp data-slot/data-state themselves (see dock-sidebar).
  'dock-overlay',
  // Full-window layers without a Radix wrapper of ours: image lightbox, call.
  'fullscreen-overlay',
])

const isVisibleOverlayElement = (el: HTMLElement) => {
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false
  }
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

const touches = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Is such an overlay open? With `area`, only overlays that touch it count (CSS pixels). */
export const hasBlockingOverlay = (doc: Document, area?: DOMRect) => {
  const openContent = doc.querySelectorAll<HTMLElement>('[data-slot][data-state="open"]')
  return Array.from(openContent).some((el) => {
    const slot = el.dataset.slot
    if (!slot || !BLOCKING_OVERLAY_SLOTS.has(slot)) return false
    return isVisibleOverlayElement(el) && (!area || touches(el.getBoundingClientRect(), area))
  })
}
