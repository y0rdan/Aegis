/**
 * Module overview: Checkout intent helpers that preserve the user's intended subscription action across the checkout handoff or return flow.
 */

import type { AccountUser } from './accountApi'
import type { PriceId } from './pricing'
import { isPriceId } from './pricing'

export const CHECKOUT_INTENT_KEY = 'aegis-academy.checkout-intent'

export function accountHasProAccess(
  user: Pick<AccountUser, 'plan' | 'planStatus'> | null | undefined,
): boolean {
  return Boolean(user && user.plan === 'pro' && ['active', 'trialing', 'past_due'].includes(user.planStatus))
}

export function shouldResumeCheckout(
  user: Pick<AccountUser, 'plan' | 'planStatus'> | null | undefined,
  pendingPrice: PriceId | null,
): boolean {
  return Boolean(pendingPrice) && !accountHasProAccess(user)
}

export function rememberCheckoutIntent(priceId: PriceId): void {
  try {
    sessionStorage.setItem(CHECKOUT_INTENT_KEY, priceId)
  } catch {
    // Storage can be unavailable in private browsing or native WebViews.
  }
}

export function readCheckoutIntent(): PriceId | null {
  try {
    const value = sessionStorage.getItem(CHECKOUT_INTENT_KEY)
    return isPriceId(value) ? value : null
  } catch {
    return null
  }
}

export function clearCheckoutIntent(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_INTENT_KEY)
  } catch {
    // Ignore storage failures when dropping a completed or cancelled intent.
  }
}
