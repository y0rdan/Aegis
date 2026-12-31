/**
 * Module overview: Animation utilities shared by interactive components. They provide reusable motion behavior and respect the application's animation settings.
 */

/**
 * Master kill switch for dashboard dials motion, page animations, and related color
 * treatment. Set this to `false` to restore today's static UI everywhere, ignoring
 * the saved user preference.
 */
export const ANIMATIONS_ENABLED = true

export const ANIMATIONS_STORAGE_KEY = 'aegis-academy.animations'
export const ANIMATIONS_ROOT_CLASS = 'animations-on'

const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

export function readAnimationsPreference(): boolean {
  if (!ANIMATIONS_ENABLED) return false
  try {
    return localStorage.getItem(ANIMATIONS_STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function writeAnimationsPreference(enabled: boolean): void {
  try {
    localStorage.setItem(ANIMATIONS_STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {
    // Private browsing or a locked-down WebView can block storage; the in-memory UI still updates.
  }
  applyAnimationsPreference()
  notify()
}

export function applyAnimationsPreference(): void {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle(ANIMATIONS_ROOT_CLASS, readAnimationsPreference())
}

export function subscribeAnimations(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
