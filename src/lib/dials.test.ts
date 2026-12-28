import { describe, expect, it } from 'vitest'
import {
  DIAL_COLOR_THRESHOLDS,
  dialColorBand,
  dueTodayDialPercent,
  overallReadinessPercent,
  streakDialPercent,
} from './dials'

describe('dashboard dials', () => {
  it('maps percents onto red, yellow, and green bands from the shared thresholds', () => {
    expect(DIAL_COLOR_THRESHOLDS).toEqual({ low: 40, high: 70 })
    expect(dialColorBand(0)).toBe('low')
    expect(dialColorBand(39)).toBe('low')
    expect(dialColorBand(40)).toBe('mid')
    expect(dialColorBand(69)).toBe('mid')
    expect(dialColorBand(70)).toBe('high')
    expect(dialColorBand(100)).toBe('high')
  })

  it('keeps the existing streak and due-today formulas', () => {
    expect(streakDialPercent(0)).toBe(0)
    expect(streakDialPercent(3)).toBe(43)
    expect(streakDialPercent(7)).toBe(100)
    expect(streakDialPercent(12)).toBe(100)
    expect(dueTodayDialPercent(0)).toBe(100)
    expect(dueTodayDialPercent(5)).toBe(50)
    expect(dueTodayDialPercent(7)).toBe(30)
    expect(dueTodayDialPercent(12)).toBe(0)
  })

  it('averages real readiness scores and treats an empty list as 0', () => {
    expect(overallReadinessPercent([])).toBe(0)
    expect(overallReadinessPercent([80, 90])).toBe(85)
  })
})
