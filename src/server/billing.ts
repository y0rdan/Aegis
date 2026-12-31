/**
 * Purpose: Billing and subscription lifecycle: processes billing events, maintains subscription state, and derives Pro entitlement from trusted billing records.
 *
 * Keep authorization and subscription decisions in the trusted server layer.
 * Client input must not override server-verified account entitlements.
 */

import type { PriceId } from '../lib/pricing'
import { isPriceId } from '../lib/pricing'
import type { ApiEnv } from './guards'
import { json } from './http'
import { readUser } from './session'
import type { AppStore, UserRecord } from './store'
import { userIsPro } from './store'

const BILLING_MESSAGE = 'Billing is not configured'
export const PRO_TRIAL_DAYS = 7

export function billingConfigured(env: ApiEnv): boolean {
  return Boolean(
    env.STRIPE_SECRET_KEY?.trim() &&
      (env.STRIPE_PRICE_ID_PRO_MONTHLY?.trim() || env.STRIPE_PRICE_ID_PRO_ANNUAL?.trim() || env.STRIPE_PRICE_ID_PRO_SEMESTER?.trim()),
  )
}

export function priceEnv(env: ApiEnv, priceId: PriceId): string | null {
  if (priceId === 'monthly') return env.STRIPE_PRICE_ID_PRO_MONTHLY?.trim() || null
  if (priceId === 'annual') return env.STRIPE_PRICE_ID_PRO_ANNUAL?.trim() || null
  return env.STRIPE_PRICE_ID_PRO_SEMESTER?.trim() || null
}

export function trialEligibleFromUser(user: {
  plan: 'free' | 'pro'
  planStatus: string
  stripeSubscriptionId?: string | null
}): boolean {
  if (user.plan === 'pro') return false
  if (user.stripeSubscriptionId) return false
  if (user.planStatus && user.planStatus !== 'none') return false
  return true
}

function disabled(): Response {
  return json({ ok: false, error: 'billing_disabled', message: BILLING_MESSAGE, charged: false }, 503)
}

async function stripeForm(
  env: ApiEnv,
  fetchImpl: typeof fetch,
  path: string,
  fields: Record<string, string>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const response = await fetchImpl(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(fields).toString(),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: response.ok, status: response.status, data }
}

async function stripeGet(
  env: ApiEnv,
  fetchImpl: typeof fetch,
  path: string,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const response = await fetchImpl(`https://api.stripe.com/v1/${path}`, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
    },
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: response.ok, status: response.status, data }
}

async function ensureCustomer(
  env: ApiEnv,
  fetchImpl: typeof fetch,
  store: AppStore,
  user: UserRecord,
  now: number,
): Promise<string | null> {
  if (user.stripeCustomerId) return user.stripeCustomerId
  const created = await stripeForm(env, fetchImpl, 'customers', {
    email: user.email,
    'metadata[user_id]': user.id,
  })
  const id = typeof created.data.id === 'string' ? created.data.id : ''
  if (!created.ok || !id.startsWith('cus_')) return null
  await store.updateUser(user.id, { stripeCustomerId: id, updatedAt: new Date(now).toISOString() })
  return id
}

function retryableStripe(): Response {
  return json({ ok: false, error: 'stripe_error', charged: false }, 502)
}

function configuredPriceIds(env: ApiEnv): Set<string> {
  return new Set(
    [env.STRIPE_PRICE_ID_PRO_MONTHLY, env.STRIPE_PRICE_ID_PRO_ANNUAL, env.STRIPE_PRICE_ID_PRO_SEMESTER]
      .map((value) => value?.trim() ?? '')
      .filter(Boolean),
  )
}

async function priceIsRecurring(
  env: ApiEnv,
  fetchImpl: typeof fetch,
  price: string,
): Promise<boolean | null> {
  const retrieved = await stripeGet(env, fetchImpl, `prices/${encodeURIComponent(price)}`)
  if (!retrieved.ok) return null
  const type = text(retrieved.data.type)
  if (type === 'one_time') return false
  if (type === 'recurring') return true
  if (asObject(retrieved.data.recurring)) return true
  return null
}

function subscriptionPriceIds(subscription: StripeObject): string[] {
  const items = asObject(subscription.items)
  const rows = items && Array.isArray(items.data) ? items.data : []
  const ids: string[] = []
  for (const row of rows) {
    const item = asObject(row)
    if (!item) continue
    if (typeof item.price === 'string' && item.price) ids.push(item.price)
    const price = asObject(item.price)
    if (price && text(price.id)) ids.push(text(price.id))
    const plan = asObject(item.plan)
    if (plan && text(plan.id)) ids.push(text(plan.id))
  }
  return ids
}

function startedAegisSubscription(subscription: StripeObject, aegisPrices: Set<string>): boolean | null {
  const status = text(subscription.status)
  if (status === 'incomplete' || status === 'incomplete_expired') return false
  const prices = subscriptionPriceIds(subscription)
  if (prices.length === 0) return null
  return prices.some((id) => aegisPrices.has(id))
}

async function customerHasPriorAegisSubscription(
  env: ApiEnv,
  fetchImpl: typeof fetch,
  customer: string,
): Promise<boolean | null> {
  const aegisPrices = configuredPriceIds(env)
  let startingAfter = ''
  for (let page = 0; page < 10; page += 1) {
    const query = new URLSearchParams({
      customer,
      status: 'all',
      limit: '100',
    })
    if (startingAfter) query.set('starting_after', startingAfter)
    const listed = await stripeGet(env, fetchImpl, `subscriptions?${query.toString()}`)
    if (!listed.ok || !Array.isArray(listed.data.data)) return null
    for (const entry of listed.data.data) {
      const subscription = asObject(entry)
      if (!subscription) return null
      const prior = startedAegisSubscription(subscription, aegisPrices)
      if (prior === null) return null
      if (prior) return true
      startingAfter = text(subscription.id) || startingAfter
    }
    if (listed.data.has_more !== true) return false
    if (!startingAfter) return null
  }
  return null
}

export async function handleBillingRoutes(
  request: Request,
  env: ApiEnv,
  store: AppStore,
  pathname: string,
  deps: { fetchImpl: typeof fetch; now: number },
): Promise<Response | null> {
  if (pathname === '/api/billing/checkout' && request.method === 'POST') {
    if (!env.STRIPE_SECRET_KEY?.trim()) return disabled()
    const user = await readUser(request, env, store, deps.now)
    if (!user) return json({ ok: false, error: 'unauthorized', charged: false }, 401)
    let priceId: PriceId = 'monthly'
    try {
      const body = (await request.json()) as { priceId?: unknown }
      if (isPriceId(body?.priceId)) priceId = body.priceId
    } catch {
      priceId = 'monthly'
    }
    const price = priceEnv(env, priceId)
    if (!price) {
      return json(
        { ok: false, error: priceId === 'semester' && billingConfigured(env) ? 'price_unavailable' : 'billing_disabled', message: BILLING_MESSAGE, charged: false },
        503,
      )
    }
    const customer = await ensureCustomer(env, deps.fetchImpl, store, user, deps.now)
    if (!customer) return retryableStripe()
    let offerTrial = false
    if (trialEligibleFromUser(user)) {
      const recurring = await priceIsRecurring(env, deps.fetchImpl, price)
      if (recurring === null) return retryableStripe()
      if (recurring) {
        const priorStripe = await customerHasPriorAegisSubscription(env, deps.fetchImpl, customer)
        if (priorStripe === null) return retryableStripe()
        offerTrial = !priorStripe
      }
    }
    const origin = new URL(request.url).origin
    const fields: Record<string, string> = {
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'line_items[0][price]': price,
      'line_items[0][quantity]': '1',
      allow_promotion_codes: 'true',
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/?checkout=cancel`,
      'subscription_data[metadata][user_id]': user.id,
    }
    if (offerTrial) {
      fields['subscription_data[trial_period_days]'] = String(PRO_TRIAL_DAYS)
      fields.payment_method_collection = 'always'
    }
    const session = await stripeForm(env, deps.fetchImpl, 'checkout/sessions', fields)
    const url = typeof session.data.url === 'string' ? session.data.url : ''
    if (!session.ok || !url) return retryableStripe()
    return json({ ok: true, url, charged: false, priceId, trial: offerTrial })
  }

  if (pathname === '/api/billing/portal' && request.method === 'POST') {
    if (!env.STRIPE_SECRET_KEY?.trim() || !billingConfigured(env)) return disabled()
    const user = await readUser(request, env, store, deps.now)
    if (!user) return json({ ok: false, error: 'unauthorized', charged: false }, 401)
    if (!user.stripeCustomerId) return json({ ok: false, error: 'billing_disabled', message: BILLING_MESSAGE, charged: false }, 409)
    const origin = new URL(request.url).origin
    const session = await stripeForm(env, deps.fetchImpl, 'billing_portal/sessions', {
      customer: user.stripeCustomerId,
      return_url: `${origin}/`,
    })
    const url = typeof session.data.url === 'string' ? session.data.url : ''
    if (!session.ok || !url) return retryableStripe()
    return json({ ok: true, url, charged: false })
  }

  if (pathname === '/api/billing/webhook' && request.method === 'POST') {
    return null
  }

  return null
}

type StripeObject = Record<string, unknown>

function asObject(value: unknown): StripeObject | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as StripeObject
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function periodEndIso(object: StripeObject, status: string, fallback: string | null): string | null {
  const trialEnd = typeof object.trial_end === 'number' ? object.trial_end : null
  const currentPeriodEnd = typeof object.current_period_end === 'number' ? object.current_period_end : null
  const unix = status === 'trialing' && trialEnd ? trialEnd : currentPeriodEnd
  return unix ? new Date(unix * 1000).toISOString() : fallback
}

function grantsPro(status: string): boolean {
  return status === 'active' || status === 'trialing' || status === 'past_due'
}

async function retrieveSubscription(
  stripe: { env: ApiEnv; fetchImpl: typeof fetch } | undefined,
  subscriptionId: string,
): Promise<StripeObject | null> {
  if (!stripe?.env.STRIPE_SECRET_KEY?.trim() || !subscriptionId.startsWith('sub_')) return null
  const retrieved = await stripeGet(stripe.env, stripe.fetchImpl, `subscriptions/${encodeURIComponent(subscriptionId)}`)
  if (!retrieved.ok) throw new Error('stripe_subscription_lookup_failed')
  return retrieved.data
}

export async function applyStripeEvent(
  store: AppStore,
  event: { id: string; type: string; data?: { object?: unknown } },
  now: number,
  stripe?: { env: ApiEnv; fetchImpl: typeof fetch },
): Promise<void> {
  const object = asObject(event.data?.object)
  if (!object) return
  const updatedAt = new Date(now).toISOString()
  if (event.type === 'checkout.session.completed') {
    const userId = text(object.client_reference_id) || text(asObject(object.metadata)?.user_id)
    const customer = text(object.customer)
    const subscription = text(object.subscription)
    if (!userId) return
    const user = await store.findUserById(userId)
    if (!user) return
    const canRetrieve = Boolean(stripe?.env.STRIPE_SECRET_KEY?.trim() && subscription.startsWith('sub_'))
    const snapshot = subscription ? await retrieveSubscription(stripe, subscription) : null
    if (canRetrieve && !snapshot) throw new Error('stripe_subscription_lookup_failed')
    const retrievedStatus = snapshot ? text(snapshot.status) : ''
    if (!retrievedStatus && user.stripeSubscriptionId && user.plan === 'pro' && grantsPro(user.planStatus)) {
      await store.updateUser(user.id, {
        stripeCustomerId: customer || user.stripeCustomerId,
        stripeSubscriptionId: subscription || user.stripeSubscriptionId,
        updatedAt,
      })
      return
    }
    const planStatus = retrievedStatus || (user.planStatus === 'trialing' ? 'trialing' : 'active')
    const source = snapshot ?? object
    await store.updateUser(user.id, {
      stripeCustomerId: customer || user.stripeCustomerId,
      stripeSubscriptionId: subscription || user.stripeSubscriptionId,
      plan: grantsPro(planStatus) ? 'pro' : user.plan,
      planStatus,
      currentPeriodEnd: periodEndIso(source, planStatus, user.currentPeriodEnd),
      updatedAt,
    })
    return
  }
  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.created' || event.type === 'customer.subscription.deleted') {
    const customer = text(object.customer)
    const userId = text(asObject(object.metadata)?.user_id)
    const user = (userId ? await store.findUserById(userId) : null) ?? (customer ? await store.findUserByStripeCustomer(customer) : null)
    if (!user) return
    const status = event.type === 'customer.subscription.deleted' ? 'canceled' : text(object.status) || 'canceled'
    const pro = grantsPro(status)
    await store.updateUser(user.id, {
      stripeCustomerId: customer || user.stripeCustomerId,
      stripeSubscriptionId: text(object.id) || user.stripeSubscriptionId,
      plan: pro ? 'pro' : 'free',
      planStatus: status,
      currentPeriodEnd: periodEndIso(object, status, user.currentPeriodEnd),
      updatedAt,
    })
  }
}

export function proFromUser(user: UserRecord | null): 'free' | 'pro' {
  return user && userIsPro(user) ? 'pro' : 'free'
}
