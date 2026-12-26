import { Capacitor } from '@capacitor/core'

export const DEFAULT_NATIVE_API_BASE = 'https://aegis-academy.yordan-borges.workers.dev'
export const NATIVE_SESSION_KEY = 'aegis-academy.native-session'

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function isNativeIos(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'
  } catch {
    return false
  }
}

export function nativeApiBase(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL ?? import.meta.env.VITE_API_BASE ?? '').trim().replace(/\/$/, '')
  return configured || DEFAULT_NATIVE_API_BASE
}

export function readNativeSessionToken(): string | null {
  if (!isNativeApp()) return null
  try {
    const token = localStorage.getItem(NATIVE_SESSION_KEY)?.trim()
    return token || null
  } catch {
    return null
  }
}

export function rememberNativeSessionToken(token: unknown): void {
  if (!isNativeApp() || typeof token !== 'string' || !token.trim()) return
  try {
    localStorage.setItem(NATIVE_SESSION_KEY, token.trim())
  } catch {
    // Storage can be unavailable in private WebView modes.
  }
}

export function clearNativeSessionToken(): void {
  try {
    localStorage.removeItem(NATIVE_SESSION_KEY)
  } catch {
    // Ignore storage failures on sign-out.
  }
}
