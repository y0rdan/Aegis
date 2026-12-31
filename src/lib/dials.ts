/**
 * Module overview: Dashboard dial calculations and formatting helpers used to present progress and readiness metrics.
 */

/** Shared color thresholds for the Home dashboard dials. */
export const DIAL_COLOR_THRESHOLDS = {
  /** Below this percent the dial is red. */
  low: 40,
  /** At or above this percent the dial is green. Between low and high is yellow. */
  high: 70,
} as const

export type DialBand = 'low' | 'mid' | 'high'

export function clampDialPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function dialColorBand(percent: number): DialBand {
  const value = clampDialPercent(percent)
  if (value < DIAL_COLOR_THRESHOLDS.low) return 'low'
  if (value < DIAL_COLOR_THRESHOLDS.high) return 'mid'
  return 'high'
}

/** Streak dial: 7 days fills the arc. Same formula the dashboard already used. */
export function streakDialPercent(streak: number): number {
  return Math.min(100, Math.round((Math.max(0, streak) / 7) * 100))
}

/**
 * Due-today dial: 0 due cards is 100%. Each due card drops the fill by 10 points,
 * floored at 0. Same formula the dashboard already used.
 */
export function dueTodayDialPercent(dueCards: number): number {
  const due = Math.max(0, dueCards)
  return due === 0 ? 100 : Math.max(0, 100 - Math.min(100, due * 10))
}

export function overallReadinessPercent(scores: number[]): number {
  if (scores.length === 0) return 0
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
}
