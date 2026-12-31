/**
 * Module overview: API base URL resolution used to direct client requests to the correct application endpoint across environments.
 */

import { isNativeApp, nativeApiBase } from './nativeApp'

export function apiUrl(path: string): string {
  if (isNativeApp()) return `${nativeApiBase()}${path}`
  const base = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')
  return `${base}${path}`
}

export function apiCredentials(): RequestCredentials {
  return apiUrl('/api/health').startsWith('http') ? 'include' : 'same-origin'
}
