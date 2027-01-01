import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ANIMATIONS_ENABLED,
  ANIMATIONS_ROOT_CLASS,
  ANIMATIONS_STORAGE_KEY,
  readAnimationsPreference,
  writeAnimationsPreference,
} from './animations'

function installLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    },
  })
}

beforeEach(() => {
  installLocalStorage()
})

afterEach(() => {
  try {
    localStorage.removeItem(ANIMATIONS_STORAGE_KEY)
  } catch {
    // Ignore missing storage in the node test environment.
  }
})

describe('animations preference', () => {
  it('defaults to on when the master switch is enabled and nothing is stored', () => {
    expect(ANIMATIONS_ENABLED).toBe(true)
    expect(readAnimationsPreference()).toBe(true)
  })

  it('turns off when localStorage stores off', () => {
    writeAnimationsPreference(false)
    expect(localStorage.getItem(ANIMATIONS_STORAGE_KEY)).toBe('off')
    expect(readAnimationsPreference()).toBe(false)
  })

  it('turns back on when localStorage stores on', () => {
    writeAnimationsPreference(false)
    writeAnimationsPreference(true)
    expect(localStorage.getItem(ANIMATIONS_STORAGE_KEY)).toBe('on')
    expect(readAnimationsPreference()).toBe(true)
  })

  it('keeps the shared animations-on class name', () => {
    expect(ANIMATIONS_ROOT_CLASS).toBe('animations-on')
  })
})
