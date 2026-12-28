export interface ScrollRect {
  top: number
  bottom: number
}

export interface SafeBounds {
  top: number
  bottom: number
}

export const ACTION_SCROLL_PAD = 12

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function motionBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

export function isRectFullyVisible(rect: ScrollRect, bounds: SafeBounds, pad = ACTION_SCROLL_PAD): boolean {
  return rect.top >= bounds.top + pad && rect.bottom <= bounds.bottom - pad
}

/** Positive delta scrolls down; negative delta scrolls up. Null means no movement. */
export function scrollDeltaToReveal(rect: ScrollRect, bounds: SafeBounds, pad = ACTION_SCROLL_PAD): number | null {
  if (isRectFullyVisible(rect, bounds, pad)) return null
  const safeHeight = bounds.bottom - bounds.top - pad * 2
  if (rect.bottom - rect.top > safeHeight) {
    return rect.top - (bounds.top + pad)
  }
  if (rect.bottom > bounds.bottom - pad) return rect.bottom - (bounds.bottom - pad)
  if (rect.top < bounds.top + pad) return rect.top - (bounds.top + pad)
  return null
}

function isShown(element: Element | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false
  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden'
}

function isOverlay(element: HTMLElement): boolean {
  const position = window.getComputedStyle(element).position
  return position === 'fixed' || position === 'sticky'
}

export function getSafeVisibleBounds(): SafeBounds {
  const viewport = window.visualViewport
  const viewTop = viewport?.offsetTop ?? 0
  const viewBottom = viewTop + (viewport?.height ?? window.innerHeight)

  let top = viewTop
  const header = document.querySelector('.site-header')
  if (isShown(header) && isOverlay(header)) {
    top = Math.max(top, header.getBoundingClientRect().bottom)
  }

  let bottom = viewBottom
  const nav = document.querySelector('.mobile-bottom-nav')
  if (
    !document.documentElement.classList.contains('keyboard-open') &&
    !document.documentElement.classList.contains('field-focused') &&
    isShown(nav) &&
    isOverlay(nav)
  ) {
    bottom = Math.min(bottom, nav.getBoundingClientRect().top)
  }

  if (bottom < top) return { top: viewTop, bottom: viewBottom }
  return { top, bottom }
}

function pageScrollTop(): number {
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0
}

export function scrollActionIntoView(element: HTMLElement | null): void {
  if (!element) return
  const delta = scrollDeltaToReveal(element.getBoundingClientRect(), getSafeVisibleBounds())
  if (delta === null || delta === 0) return
  window.scrollTo({ top: Math.max(0, pageScrollTop() + delta), behavior: motionBehavior() })
}

export function scrollSectionIntoView(element: HTMLElement | null): void {
  if (!element) return
  const bounds = getSafeVisibleBounds()
  const rect = element.getBoundingClientRect()
  const nextTop = pageScrollTop() + rect.top - bounds.top - ACTION_SCROLL_PAD
  window.scrollTo({ top: Math.max(0, nextTop), behavior: motionBehavior() })
}

export function scrollPageToTop(): void {
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
}

export function afterLayout(callback: () => void): () => void {
  let inner = 0
  const outer = window.requestAnimationFrame(() => {
    inner = window.requestAnimationFrame(callback)
  })
  return () => {
    window.cancelAnimationFrame(outer)
    window.cancelAnimationFrame(inner)
  }
}
