import { describe, expect, it, vi } from 'vitest'
import { SAMPLE_NOTES_EN } from '../data/samples'
import { generateDeck } from './clientApi'

describe('client generate fallback', () => {
  it('returns a flagged offline deck when the API rate-limits the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'rate_limited' }), { status: 429 })),
    )
    const result = await generateDeck({ sourceType: 'notes', language: 'en', text: SAMPLE_NOTES_EN, title: 'Synapses' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.fallback).toBe(true)
    expect(result.offlineFallback).toBe(true)
    vi.unstubAllGlobals()
  })

  it('keeps a quotaExceeded success payload from the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: true,
            demo: false,
            fallback: true,
            truncated: false,
            quotaExceeded: true,
            title: 'Synapses',
            description: 'Local',
            cards: [{ front: 'A', back: 'B', explanation: 'C' }],
            sourceLabel: '',
            language: 'en',
            sourceType: 'notes',
            examQuestions: [],
            studyGuide: { summary: 'Guide', sections: [] },
          }),
          { status: 200 },
        ),
      ),
    )
    const result = await generateDeck({ sourceType: 'notes', language: 'en', text: SAMPLE_NOTES_EN, title: 'Synapses' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.quotaExceeded).toBe(true)
    vi.unstubAllGlobals()
  })
})
