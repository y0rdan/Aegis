import { describe, expect, it } from 'vitest'
import { isKeyboardOpenInset, keyboardInsetFromViewport } from './keyboardViewport'

describe('keyboard viewport', () => {
  it('measures the covered keyboard area from the visual viewport', () => {
    expect(keyboardInsetFromViewport({ innerHeight: 844, height: 844, offsetTop: 0 })).toBe(0)
    expect(keyboardInsetFromViewport({ innerHeight: 844, height: 508, offsetTop: 0 })).toBe(336)
    expect(keyboardInsetFromViewport({ innerHeight: 844, height: 500, offsetTop: 24 })).toBe(320)
  })

  it('treats a large inset as an open keyboard', () => {
    expect(isKeyboardOpenInset(0)).toBe(false)
    expect(isKeyboardOpenInset(40)).toBe(false)
    expect(isKeyboardOpenInset(280)).toBe(true)
  })
})
