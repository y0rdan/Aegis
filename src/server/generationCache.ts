import { PROMPT_VERSION } from './llm'
import type { LlmDraft } from '../lib/generate'
import type { Locale } from '../types'

export interface GenerationCacheInput {
  text: string
  language: Locale
  title?: string
  cert?: string
  plan: 'free' | 'pro'
  model: string
}

export async function generationCacheKey(input: GenerationCacheInput): Promise<string> {
  const material = JSON.stringify({
    v: PROMPT_VERSION,
    text: input.text.replace(/\r\n/g, '\n'),
    language: input.language,
    title: input.title ?? '',
    cert: input.cert ?? '',
    plan: input.plan,
    model: input.model,
  })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function parseCachedDraft(payload: string): LlmDraft | null {
  try {
    const parsed = JSON.parse(payload) as LlmDraft
    if (!parsed || !Array.isArray(parsed.cards) || parsed.cards.length < 3) return null
    return parsed
  } catch {
    return null
  }
}
