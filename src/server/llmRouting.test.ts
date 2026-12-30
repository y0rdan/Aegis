import { describe, expect, it, vi } from 'vitest'
import { SAMPLE_NOTES_EN } from '../data/samples'
import { handleApi } from './handler'
import { resolveLlmRoute } from './llm'
import { MemoryStore } from './store'

const STANDARD_MODEL = 'deepseek/deepseek-v4.1-flash'
const PRO_MODEL = 'deepseek/deepseek-v4-pro'

const modelCards = {
  choices: [
    {
      message: {
        content: JSON.stringify({
          title: 'Synapses',
          description: 'From the model',
          cards: [
            { front: 'One', back: 'First answer', explanation: 'From the source.' },
            { front: 'Two', back: 'Second answer', explanation: 'Also from the source.' },
            { front: 'Three', back: 'Third answer', explanation: 'Still from the source.' },
          ],
        }),
      },
    },
  ],
}

function cookiePair(response: Response): string {
  return (response.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

function generateRequest(cookie?: string, extra: Record<string, unknown> = {}) {
  return new Request('http://aegis-academy.test/api/generate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({
      sourceType: 'notes',
      language: 'en',
      text: SAMPLE_NOTES_EN,
      title: 'Synapses',
      ...extra,
    }),
  })
}

function modelFromCall(call: unknown): string {
  const init = (call as [RequestInfo | URL, RequestInit | undefined])[1]
  const payload = JSON.parse(String(init?.body ?? '{}')) as { model?: string }
  return payload.model ?? ''
}

async function signedInUser(plan: 'free' | 'pro', planStatus: string) {
  const store = new MemoryStore()
  const now = 1_700_000_000_000
  const signup = await handleApi(
    new Request('http://aegis-academy.test/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'ada@example.com', password: 'aegis-academy-pass-1' }),
    }),
    {},
    { store, now: () => now },
  )
  const me = (await signup.json()) as { user: { id: string } }
  await store.updateUser(me.user.id, { plan, planStatus })
  return { store, now, cookie: cookiePair(signup), userId: me.user.id }
}

describe('LLM model routing', () => {
  it('selects the Pro model only for a verified Pro plan', () => {
    const env = { LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL }
    expect(resolveLlmRoute(env, 'pro')).toEqual({ model: PRO_MODEL, modelTier: 'pro' })
    expect(resolveLlmRoute(env, 'free')).toEqual({ model: STANDARD_MODEL, modelTier: 'standard' })
    expect(resolveLlmRoute({ LLM_MODEL: STANDARD_MODEL }, 'pro')).toEqual({
      model: STANDARD_MODEL,
      modelTier: 'standard',
    })
  })

  it('routes active and trialing Pro members to LLM_MODEL_PRO', async () => {
    for (const planStatus of ['active', 'trialing'] as const) {
      const { store, now, cookie } = await signedInUser('pro', planStatus)
      const fetchImpl = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
      const response = await handleApi(
        generateRequest(cookie),
        { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
        { store, fetchImpl, now: () => now },
      )
      const body = (await response.json()) as { ok: boolean; fallback: boolean; modelTier?: string }
      expect(response.status).toBe(200)
      expect(body.ok).toBe(true)
      expect(body.fallback).toBe(false)
      expect(body.modelTier).toBe('pro')
      expect(fetchImpl.mock.calls.length).toBeGreaterThan(0)
      expect(fetchImpl.mock.calls.every((call) => modelFromCall(call) === PRO_MODEL)).toBe(true)
    }
  })

  it('routes Free members and guests to LLM_MODEL', async () => {
    const guestFetch = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
    const guest = await handleApi(
      generateRequest(),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
      { fetchImpl: guestFetch, store: new MemoryStore() },
    )
    const guestBody = (await guest.json()) as { modelTier?: string; fallback: boolean }
    expect(guest.status).toBe(200)
    expect(guestBody.fallback).toBe(false)
    expect(guestBody.modelTier).toBe('standard')
    expect(guestFetch.mock.calls.every((call) => modelFromCall(call) === STANDARD_MODEL)).toBe(true)

    const { store, now, cookie } = await signedInUser('free', 'none')
    const freeFetch = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
    const free = await handleApi(
      generateRequest(cookie),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
      { store, fetchImpl: freeFetch, now: () => now },
    )
    const freeBody = (await free.json()) as { modelTier?: string }
    expect(free.status).toBe(200)
    expect(freeBody.modelTier).toBe('standard')
    expect(freeFetch.mock.calls.every((call) => modelFromCall(call) === STANDARD_MODEL)).toBe(true)
  })

  it('ignores a client-supplied plan or model and keeps Free users on LLM_MODEL', async () => {
    const { store, now, cookie } = await signedInUser('free', 'none')
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
    const response = await handleApi(
      generateRequest(cookie, { plan: 'pro', model: PRO_MODEL, modelTier: 'pro' }),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
      { store, fetchImpl, now: () => now },
    )
    const body = (await response.json()) as { modelTier?: string }
    expect(response.status).toBe(200)
    expect(body.modelTier).toBe('standard')
    expect(fetchImpl.mock.calls.every((call) => modelFromCall(call) === STANDARD_MODEL)).toBe(true)
  })

  it('does not treat a canceled Pro record as entitled to the Pro model', async () => {
    const { store, now, cookie } = await signedInUser('pro', 'canceled')
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
    const response = await handleApi(
      generateRequest(cookie, { plan: 'pro' }),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
      { store, fetchImpl, now: () => now },
    )
    expect(response.status).toBe(200)
    expect(fetchImpl.mock.calls.every((call) => modelFromCall(call) === STANDARD_MODEL)).toBe(true)
  })

  it('does not downgrade Pro requests to LLM_MODEL when the Pro model is rate-limited or errors', async () => {
    const { store, now, cookie } = await signedInUser('pro', 'active')
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as { model?: string }
      if (payload.model === PRO_MODEL) return new Response('rate limited', { status: 429 })
      return new Response(JSON.stringify(modelCards), { status: 200 })
    })
    const response = await handleApi(
      generateRequest(cookie),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL, LLM_MODEL_PRO: PRO_MODEL },
      { store, fetchImpl, now: () => now },
    )
    const body = (await response.json()) as { ok: boolean; fallback: boolean; modelTier?: string; cards: unknown[] }
    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.fallback).toBe(true)
    expect(body.modelTier).toBeUndefined()
    expect(body.cards.length).toBeGreaterThanOrEqual(3)
    expect(fetchImpl.mock.calls.some((call) => modelFromCall(call) === PRO_MODEL)).toBe(true)
    expect(fetchImpl.mock.calls.every((call) => modelFromCall(call) === PRO_MODEL)).toBe(true)
  })

  it('uses LLM_MODEL for Pro members when LLM_MODEL_PRO is unset', async () => {
    const { store, now, cookie } = await signedInUser('pro', 'trialing')
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(modelCards), { status: 200 }))
    const response = await handleApi(
      generateRequest(cookie),
      { LLM_API_KEY: 'test-key', LLM_MODEL: STANDARD_MODEL },
      { store, fetchImpl, now: () => now },
    )
    const body = (await response.json()) as { modelTier?: string; fallback: boolean }
    expect(response.status).toBe(200)
    expect(body.fallback).toBe(false)
    expect(body.modelTier).toBe('standard')
    expect(fetchImpl.mock.calls.every((call) => modelFromCall(call) === STANDARD_MODEL)).toBe(true)
  })
})
