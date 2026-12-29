import { describe, expect, it } from 'vitest'
import {
  CHUNK_OVERLAP,
  CHUNK_SIZE,
  CHUNK_TRIGGER,
  chunkItemBudget,
  interleaveCards,
  isNearDuplicate,
  selectSourceChunks,
} from './chunks'

describe('source chunks', () => {
  it('keeps a short source in one chunk', () => {
    expect(selectSourceChunks('a'.repeat(CHUNK_TRIGGER))).toHaveLength(1)
  })

  it('covers a long source with contiguous overlapping chunks', () => {
    const text = Array.from({ length: 80_000 }, (_, index) => String.fromCharCode(65 + (index % 23))).join('')
    const chunks = selectSourceChunks(text)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.length).toBeLessThanOrEqual(3)
    expect(chunks[0]?.startsWith(text.slice(0, 20))).toBe(true)
    expect(chunks.at(-1)?.endsWith(text.slice(-20))).toBe(true)
    const rebuilt = chunks.reduce((covered, chunk, index) => {
      if (index === 0) return chunk
      const overlap = Math.min(CHUNK_OVERLAP, chunk.length, covered.length)
      expect(covered.endsWith(chunk.slice(0, overlap)) || chunk.startsWith(covered.slice(-overlap))).toBe(true)
      return covered + chunk.slice(overlap)
    }, '')
    expect(rebuilt.length).toBeGreaterThanOrEqual(text.length - CHUNK_OVERLAP)
    expect(text.startsWith(chunks[0] ?? '')).toBe(true)
    const joined = chunks.join('')
    expect(joined.includes(text.slice(20_000, 20_040))).toBe(true)
    expect(joined.includes(text.slice(40_000, 40_040))).toBe(true)
    expect(joined.includes(text.slice(60_000, 60_040))).toBe(true)
  })

  it('asks multi-chunk calls for a share of the final deck', () => {
    expect(chunkItemBudget(1)).toEqual({ cards: 16, questions: 20, compact: false })
    expect(chunkItemBudget(3).cards).toBeLessThan(16)
    expect(chunkItemBudget(3).questions).toBeLessThan(20)
    expect(chunkItemBudget(3).compact).toBe(true)
    expect(CHUNK_SIZE).toBe(14_000)
  })
})

describe('near-duplicate cards', () => {
  it('drops punctuation and wording variants of the same card', () => {
    expect(isNearDuplicate('What is a firewall?', 'What is a firewall')).toBe(true)
    const merged = interleaveCards([
      [
        { front: 'What is a firewall?', back: 'A filter for network traffic.', explanation: 'From the notes.' },
        { front: 'What is MFA?', back: 'More than one proof of identity.', explanation: 'From the notes.' },
      ],
      [
        { front: 'What is a firewall', back: 'A filter for network traffic', explanation: 'Same idea.' },
        { front: 'What is phishing?', back: 'A fake message that steals secrets.', explanation: 'From the notes.' },
      ],
    ])
    expect(merged.map((card) => card.front)).toEqual(['What is a firewall?', 'What is MFA?', 'What is phishing?'])
  })
})
