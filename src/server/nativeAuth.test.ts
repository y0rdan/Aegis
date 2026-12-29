import { describe, expect, it } from 'vitest'
import worker from '../../worker/index'
import { handleApi } from './handler'
import { MemoryStore } from './store'

function cookiePair(response: Response): string {
  return (response.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

describe('native iOS API access', () => {
  it('allows the Capacitor origin, returns a session token, and keeps web cookies HttpOnly', async () => {
    const store = new MemoryStore()
    const now = 1_700_000_000_000
    const native = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/signup', {
        method: 'POST',
        headers: { origin: 'capacitor://localhost', 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'ios@example.com', password: 'lumen-pass-1' }),
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    expect(native.status).toBe(201)
    const nativeBody = (await native.json()) as { sessionToken?: string; user?: { email: string } }
    expect(nativeBody.user?.email).toBe('ios@example.com')
    expect(nativeBody.sessionToken).toMatch(/^ses_/)
    expect(native.headers.get('set-cookie')).toContain('SameSite=None')
    expect(native.headers.get('set-cookie')).toContain('Secure')
    expect(native.headers.get('set-cookie')).toContain('HttpOnly')

    const web = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/signup', {
        method: 'POST',
        headers: { origin: 'https://aegis-academy.yordan-borges.workers.dev', 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'web@example.com', password: 'lumen-pass-1' }),
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    const webBody = (await web.json()) as { sessionToken?: string }
    expect(web.status).toBe(201)
    expect(webBody.sessionToken).toBeUndefined()
    expect(web.headers.get('set-cookie')).toContain('SameSite=Lax')
  })

  it('accepts a native Bearer session and still rejects a foreign browser origin', async () => {
    const store = new MemoryStore()
    const now = 1_700_000_000_000
    const signup = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/signup', {
        method: 'POST',
        headers: { origin: 'capacitor://localhost', 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'bearer@example.com', password: 'lumen-pass-1' }),
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    const token = ((await signup.json()) as { sessionToken: string }).sessionToken
    const me = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/me', {
        headers: { origin: 'capacitor://localhost', authorization: `Bearer ${token}` },
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    expect(me.status).toBe(200)
    expect(await me.json()).toMatchObject({ ok: true, user: { email: 'bearer@example.com' } })

    const decks = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/decks', {
        headers: { origin: 'capacitor://localhost', authorization: `Bearer ${token}` },
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    expect(decks.status).toBe(200)

    const foreign = await handleApi(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'bearer@example.com', password: 'lumen-pass-1' }),
      }),
      { APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
      { store, now: () => now },
    )
    expect(foreign.status).toBe(403)
    expect(cookiePair(signup).startsWith('aegis-academy_session=')).toBe(true)
  })

  it('answers Capacitor preflight with credentialed CORS headers', async () => {
    const response = await worker.fetch(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/auth/login', {
        method: 'OPTIONS',
        headers: {
          origin: 'capacitor://localhost',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type, authorization',
        },
      }),
      { APP_ENV: 'production', APP_URL: 'https://aegis-academy.yordan-borges.workers.dev' },
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe('capacitor://localhost')
    expect(response.headers.get('access-control-allow-credentials')).toBe('true')
    expect(response.headers.get('access-control-allow-headers')).toContain('authorization')
  })

  it('keeps /api/health CORS working for the Capacitor origin', async () => {
    const response = await worker.fetch(
      new Request('https://aegis-academy.yordan-borges.workers.dev/api/health', {
        headers: { origin: 'capacitor://localhost' },
      }),
      { APP_ENV: 'production', APP_URL: 'https://aegis-academy.yordan-borges.workers.dev', LLM_API_KEY: 'secret' },
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe('capacitor://localhost')
    expect(response.headers.get('access-control-allow-credentials')).toBe('true')
    const body = (await response.json()) as Record<string, unknown>
    expect(body).toEqual({
      ok: true,
      llmConfigured: true,
      billingEnabled: false,
      models: { standard: 'gpt-4o-mini', pro: 'gpt-4o-mini' },
    })
    expect(JSON.stringify(body)).not.toContain('secret')
  })
})
