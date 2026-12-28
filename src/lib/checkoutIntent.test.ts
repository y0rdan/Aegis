import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  accountHasProAccess,
  clearCheckoutIntent,
  readCheckoutIntent,
  rememberCheckoutIntent,
  shouldResumeCheckout,
} from './checkoutIntent'

function installSessionStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'sessionStorage', {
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
  installSessionStorage()
})

afterEach(() => {
  clearCheckoutIntent()
})

describe('checkout intent', () => {
  it('treats active, trialing, and past_due Pro accounts as already subscribed', () => {
    expect(accountHasProAccess({ plan: 'pro', planStatus: 'active' })).toBe(true)
    expect(accountHasProAccess({ plan: 'pro', planStatus: 'trialing' })).toBe(true)
    expect(accountHasProAccess({ plan: 'pro', planStatus: 'past_due' })).toBe(true)
    expect(accountHasProAccess({ plan: 'free', planStatus: 'none' })).toBe(false)
    expect(accountHasProAccess({ plan: 'pro', planStatus: 'canceled' })).toBe(false)
  })

  it('resumes checkout only for a remembered price when the account is not Pro', () => {
    expect(shouldResumeCheckout({ plan: 'free', planStatus: 'none' }, 'annual')).toBe(true)
    expect(shouldResumeCheckout({ plan: 'pro', planStatus: 'trialing' }, 'monthly')).toBe(false)
    expect(shouldResumeCheckout({ plan: 'free', planStatus: 'none' }, null)).toBe(false)
  })

  it('stores and clears the selected price', () => {
    rememberCheckoutIntent('semester')
    expect(readCheckoutIntent()).toBe('semester')
    clearCheckoutIntent()
    expect(readCheckoutIntent()).toBeNull()
  })
})
