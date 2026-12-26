import { describe, expect, it } from 'vitest'
import { apiUrl } from './apiBase'
import { DEFAULT_NATIVE_API_BASE, isNativeApp, nativeApiBase } from './nativeApp'

describe('api routing', () => {
  it('keeps relative /api paths on web', () => {
    expect(isNativeApp()).toBe(false)
    expect(apiUrl('/api/health')).toBe('/api/health')
    expect(apiUrl('/api/auth/login')).toBe('/api/auth/login')
  })

  it('defaults the native API origin to the production Worker', () => {
    expect(nativeApiBase()).toBe(DEFAULT_NATIVE_API_BASE)
    expect(DEFAULT_NATIVE_API_BASE).toBe('https://aegis-academy.yordan-borges.workers.dev')
  })
})
