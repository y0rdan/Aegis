import { describe, expect, it } from 'vitest'
import { isRectFullyVisible, scrollDeltaToReveal } from './scroll'

const bounds = { top: 56, bottom: 786 }

describe('action button visibility', () => {
  it('treats a button fully inside the safe area as visible', () => {
    expect(isRectFullyVisible({ top: 640, bottom: 684 }, bounds)).toBe(true)
    expect(scrollDeltaToReveal({ top: 640, bottom: 684 }, bounds)).toBeNull()
  })

  it('asks to scroll down when the button sits below the safe area or behind the bottom nav', () => {
    expect(isRectFullyVisible({ top: 760, bottom: 804 }, bounds)).toBe(false)
    expect(scrollDeltaToReveal({ top: 760, bottom: 804 }, bounds)).toBe(804 - (786 - 12))
  })

  it('asks to scroll up when the button is clipped by the sticky header', () => {
    expect(scrollDeltaToReveal({ top: 40, bottom: 84 }, bounds)).toBe(40 - (56 + 12))
  })

  it('does not move a button that already clears the header and bottom nav with padding', () => {
    expect(scrollDeltaToReveal({ top: 68, bottom: 774 }, bounds)).toBeNull()
  })
})
