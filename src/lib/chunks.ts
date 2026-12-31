/**
 * Module overview: Text and content chunking helpers used to split large source material into manageable units for processing.
 */

export interface ChunkCard {
  front: string
  back: string
  explanation: string
}

export const CHUNK_TRIGGER = 15_000
export const CHUNK_SIZE = 14_000
export const CHUNK_OVERLAP = 600
export const MAX_SOURCE_CHUNKS = 3
export const MERGED_CARD_CAP = 15
export const MERGED_QUESTION_CAP = 20

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'in',
  'on',
  'for',
  'and',
  'or',
  'is',
  'are',
  'was',
  'were',
  'be',
  'what',
  'which',
  'who',
  'how',
  'why',
  'does',
  'do',
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'de',
  'del',
  'que',
  'qué',
  'en',
  'por',
  'para',
  'y',
  'o',
  'es',
  'son',
])

export function selectSourceChunks(text: string): string[] {
  if (text.length <= CHUNK_TRIGGER) return [text]
  const count = Math.min(MAX_SOURCE_CHUNKS, Math.max(2, Math.ceil(text.length / CHUNK_SIZE)))
  const overlap = Math.min(CHUNK_OVERLAP, Math.max(80, Math.floor(text.length / 40)))
  const size = Math.ceil((text.length + overlap * (count - 1)) / count)
  const chunks: string[] = []
  let start = 0
  for (let index = 0; index < count; index += 1) {
    const end = index === count - 1 ? text.length : Math.min(text.length, start + size)
    const slice = text.slice(start, end)
    if (slice) chunks.push(slice)
    if (end >= text.length) break
    start = Math.max(0, end - overlap)
  }
  return chunks.length > 0 ? chunks : [text]
}

export function chunkItemBudget(chunkCount: number): { cards: number; questions: number; compact: boolean } {
  if (chunkCount <= 1) return { cards: 16, questions: 20, compact: false }
  return {
    cards: Math.max(5, Math.ceil(MERGED_CARD_CAP / chunkCount) + 1),
    questions: Math.max(6, Math.ceil(MERGED_QUESTION_CAP / chunkCount) + 1),
    compact: true,
  }
}

export function normalizeForDedupe(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function contentWords(value: string): Set<string> {
  return new Set(
    normalizeForDedupe(value)
      .split(' ')
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word)),
  )
}

export function isNearDuplicate(left: string, right: string): boolean {
  const a = normalizeForDedupe(left)
  const b = normalizeForDedupe(right)
  if (!a || !b) return false
  if (a === b) return true
  const aWords = contentWords(left)
  const bWords = contentWords(right)
  if (aWords.size === 0 || bWords.size === 0) return a === b
  let overlap = 0
  for (const word of aWords) if (bWords.has(word)) overlap += 1
  const union = aWords.size + bWords.size - overlap
  const jaccard = union === 0 ? 0 : overlap / union
  const coverage = overlap / Math.min(aWords.size, bWords.size)
  return jaccard >= 0.82 || (coverage >= 0.92 && Math.abs(a.length - b.length) <= Math.max(12, Math.min(a.length, b.length) * 0.35))
}

export function interleaveCards(groups: ChunkCard[][], cap = MERGED_CARD_CAP): ChunkCard[] {
  const kept: ChunkCard[] = []
  const longest = groups.reduce((max, group) => Math.max(max, group.length), 0)
  for (let index = 0; index < longest && kept.length < cap; index += 1) {
    for (const group of groups) {
      const card = group[index]
      if (!card) continue
      const front = card.front.trim()
      const back = card.back.trim()
      if (front.length < 2 || back.length < 2) continue
      if (front.toLowerCase() === back.toLowerCase()) continue
      if (kept.some((existing) => isNearDuplicate(existing.front, front) || isNearDuplicate(`${existing.front} ${existing.back}`, `${front} ${back}`))) {
        continue
      }
      kept.push({ front, back, explanation: card.explanation.trim() || back })
      if (kept.length >= cap) break
    }
  }
  return kept
}
