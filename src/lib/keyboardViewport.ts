import { afterLayout } from './scroll'

const KEYBOARD_OPEN_PX = 80
const FIELD_PAD = 16

export interface ViewportBox {
  offsetTop: number
  height: number
  innerHeight: number
}

export function keyboardInsetFromViewport(view: ViewportBox): number {
  return Math.max(0, Math.round(view.innerHeight - view.height - view.offsetTop))
}

export function isKeyboardOpenInset(inset: number): boolean {
  return inset >= KEYBOARD_OPEN_PX
}

function readViewport(): ViewportBox {
  const viewport = window.visualViewport
  return {
    offsetTop: viewport?.offsetTop ?? 0,
    height: viewport?.height ?? window.innerHeight,
    innerHeight: window.innerHeight,
  }
}

export function isTextEntry(element: EventTarget | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false
  if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly
  if (element instanceof HTMLSelectElement) return !element.disabled
  if (!(element instanceof HTMLInputElement) || element.disabled || element.readOnly) return false
  return !['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'].includes(element.type)
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  let node = element.parentElement
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node)
    const overflowY = style.overflowY
    if ((overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') && node.scrollHeight > node.clientHeight + 1) {
      return node
    }
    node = node.parentElement
  }
  return null
}

function cssViewportHeight(): number | null {
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--visual-viewport-height').trim()
  if (!raw.endsWith('px')) return null
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}

function visibleBounds(): { top: number; bottom: number } {
  const view = readViewport()
  const cssHeight = cssViewportHeight()
  const height = cssHeight ? Math.min(view.height, cssHeight) : view.height
  let top = view.offsetTop
  let bottom = view.offsetTop + height
  const header = document.querySelector('.site-header')
  if (header instanceof HTMLElement) {
    const style = window.getComputedStyle(header)
    if (style.display !== 'none' && (style.position === 'fixed' || style.position === 'sticky')) {
      top = Math.max(top, header.getBoundingClientRect().bottom)
    }
  }
  if (!document.documentElement.classList.contains('keyboard-open') && !document.documentElement.classList.contains('field-focused')) {
    const nav = document.querySelector('.mobile-bottom-nav')
    if (nav instanceof HTMLElement) {
      const style = window.getComputedStyle(nav)
      if (style.display !== 'none' && style.position === 'fixed') {
        bottom = Math.min(bottom, nav.getBoundingClientRect().top)
      }
    }
  }
  return { top, bottom }
}

export function revealFocusedField(element: HTMLElement | null = document.activeElement instanceof HTMLElement ? document.activeElement : null): void {
  if (!element || !isTextEntry(element)) return
  const bounds = visibleBounds()
  const rect = element.getBoundingClientRect()
  const parent = scrollParent(element)
  if (parent) {
    const parentRect = parent.getBoundingClientRect()
    const top = Math.max(bounds.top, parentRect.top) + FIELD_PAD
    const bottom = Math.min(bounds.bottom, parentRect.bottom) - FIELD_PAD
    if (rect.bottom > bottom) parent.scrollTop += rect.bottom - bottom
    else if (rect.top < top) parent.scrollTop -= top - rect.top
  }

  const next = element.getBoundingClientRect()
  if (next.bottom > bounds.bottom - FIELD_PAD) {
    window.scrollBy({ top: next.bottom - (bounds.bottom - FIELD_PAD), behavior: 'auto' })
  } else if (next.top < bounds.top + FIELD_PAD) {
    window.scrollBy({ top: next.top - (bounds.top + FIELD_PAD), behavior: 'auto' })
  }
}

function applyViewportVars(nativeKeyboardHeight = 0): void {
  const view = readViewport()
  const visualInset = keyboardInsetFromViewport(view)
  const inset = Math.max(visualInset, nativeKeyboardHeight)
  const root = document.documentElement
  root.style.setProperty('--visual-viewport-offset-top', `${Math.round(view.offsetTop)}px`)
  root.style.setProperty('--visual-viewport-height', `${Math.round(view.height)}px`)
  root.style.setProperty('--keyboard-inset', `${inset}px`)
  root.classList.toggle('keyboard-open', isKeyboardOpenInset(inset) || nativeKeyboardHeight >= KEYBOARD_OPEN_PX)
}

export function installKeyboardViewport(): () => void {
  let nativeKeyboardHeight = 0
  const sync = () => {
    applyViewportVars(nativeKeyboardHeight)
    const active = document.activeElement
    if (isTextEntry(active)) revealFocusedField(active)
  }

  const onFocusIn = (event: FocusEvent) => {
    if (!isTextEntry(event.target)) return
    document.documentElement.classList.add('field-focused')
    afterLayout(() => revealFocusedField(event.target as HTMLElement))
    window.setTimeout(() => revealFocusedField(event.target as HTMLElement), 80)
    window.setTimeout(() => revealFocusedField(event.target as HTMLElement), 280)
  }

  const onFocusOut = () => {
    window.setTimeout(() => {
      if (!isTextEntry(document.activeElement)) {
        document.documentElement.classList.remove('field-focused')
      }
    }, 0)
  }

  applyViewportVars()
  window.visualViewport?.addEventListener('resize', sync)
  window.visualViewport?.addEventListener('scroll', sync)
  window.addEventListener('resize', sync)
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)

  const nativeHandles: Array<{ remove: () => Promise<void> }> = []
  void import('@capacitor/keyboard')
    .then(async ({ Keyboard }) => {
      nativeHandles.push(
        await Keyboard.addListener('keyboardWillShow', (info) => {
          nativeKeyboardHeight = info.keyboardHeight
          sync()
        }),
      )
      nativeHandles.push(
        await Keyboard.addListener('keyboardDidShow', (info) => {
          nativeKeyboardHeight = info.keyboardHeight
          sync()
        }),
      )
      nativeHandles.push(
        await Keyboard.addListener('keyboardWillHide', () => {
          nativeKeyboardHeight = 0
          sync()
        }),
      )
    })
    .catch(() => undefined)

  return () => {
    window.visualViewport?.removeEventListener('resize', sync)
    window.visualViewport?.removeEventListener('scroll', sync)
    window.removeEventListener('resize', sync)
    document.removeEventListener('focusin', onFocusIn)
    document.removeEventListener('focusout', onFocusOut)
    for (const handle of nativeHandles) void handle.remove()
  }
}
