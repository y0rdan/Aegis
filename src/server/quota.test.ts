import { describe, expect, it, vi } from 'vitest'
import { SAMPLE_NOTES_EN } from '../data/samples'
import { FREE_MONTHLY_GENERATIONS } from '../lib/pricing'
import { handleApi } from './handler'
import { MemoryStore } from './store'

const modelResponse = () =>
  new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              cards: [
                { front: 'One', back: 'First answer', explanation: 'From the source.' },
                { front: 'Two', back: 'Second answer', explanation: 'Also from the source.' },
                { front: 'Three', back: 'Third answer', explanation: 'Still from the source.' },
              ],
            }),
          },
        },
      ],
    }),
    { status: 200 },
  )

function generateRequest(text = SAMPLE_NOTES_EN) {
  return new Request('http://aegis-academy.test/api/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sourceType: 'notes', language: 'en', text, title: 'Synapses' }),
  })
}

describe('generation quota and cache', () => {
  it('lets only the remaining monthly slot through when two requests race', async () => {
    const store = new MemoryStore()
    const now = Date.UTC(2026, 11, 15)
    const signup = await handleApi(
      new Request('http://aegis-academy.test/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email: 'quota@example.com', password: 'aegis-academy-pass-1' }),
      }),
      {},
      { store, now: () => now },
    )
    const cookie = (signup.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    const me = (await signup.json()) as { user: { id: string } }
    for (let index = 0; index < FREE_MONTHLY_GENERATIONS - 1; index += 1) {
      await store.recordGeneration({
        id: `seed-${index}`,
        userId: me.user.id,
        ipHash: null,
        createdAt: new Date(now).toISOString(),
      })
    }
    const fetchImpl = vi.fn(async () => modelResponse())
    const env = { LLM_API_KEY: 'test-key' }
    const deps = { store, fetchImpl, now: () => now, resolvePlan: async () => 'free' as const }
    const request = (text: string) =>
      new Request('http://aegis-academy.test/api/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ sourceType: 'notes', language: 'en', text, title: 'Synapses' }),
      })
    const [first, second] = await Promise.all([
      handleApi(request(`${SAMPLE_NOTES_EN}\nRace A`), env, deps),
      handleApi(request(`${SAMPLE_NOTES_EN}\nRace B`), env, deps),
    ])
    const bodies = [(await first.json()) as { fallback: boolean; quotaExceeded?: boolean }, (await second.json()) as { fallback: boolean; quotaExceeded?: boolean }]
    expect(bodies.filter((body) => body.quotaExceeded).length).toBe(1)
    expect(bodies.filter((body) => !body.fallback && !body.quotaExceeded).length).toBe(1)
    expect(store.usage.filter((event) => event.userId === me.user.id)).toHaveLength(FREE_MONTHLY_GENERATIONS)
  })

  it('does not charge a guest when the remote model fails', async () => {
    const store = new MemoryStore()
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'nope' } }] }), { status: 200 }))
    const response = await handleApi(generateRequest(), { LLM_API_KEY: 'test-key' }, { store, fetchImpl, now: () => 1_700_000_000_000 })
    const body = (await response.json()) as { ok: boolean; error?: string }
    expect(body.ok).toBe(false)
    expect(body.error).toBe('ai_failed')
    expect(store.usage).toHaveLength(0)
    const guestKey = [...store.rates.keys()].find((key) => key.startsWith('gen-guest:'))
    expect(guestKey ? store.rates.get(guestKey)?.count ?? 0 : 0).toBe(0)
  })

  it('returns a cached draft without calling the model again', async () => {
    const store = new MemoryStore()
    const fetchImpl = vi.fn(async () => modelResponse())
    const env = { LLM_API_KEY: 'test-key' }
    const deps = { store, fetchImpl, now: () => 1_700_000_000_000 }
    const first = await handleApi(generateRequest(), env, deps)
    expect(((await first.json()) as { fallback: boolean }).fallback).toBe(false)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const second = await handleApi(generateRequest(), env, deps)
    const body = (await second.json()) as { fallback: boolean; cached?: boolean }
    expect(body.fallback).toBe(false)
    expect(body.cached).toBe(true)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(store.usage).toHaveLength(1)
  })
})
