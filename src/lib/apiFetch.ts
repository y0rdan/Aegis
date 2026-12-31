/**
 * Module overview: Fetch wrapper for API calls. It standardizes request construction, response parsing, and error handling for client-server communication.
 */

import { apiCredentials, apiUrl } from './apiBase'
import { isNativeApp, readNativeSessionToken } from './nativeApp'

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (isNativeApp()) {
    const token = readNativeSessionToken()
    if (token && !headers.has('authorization')) headers.set('authorization', `Bearer ${token}`)
  }
  return fetch(apiUrl(path), {
    ...init,
    credentials: init.credentials ?? apiCredentials(),
    headers,
  })
}
