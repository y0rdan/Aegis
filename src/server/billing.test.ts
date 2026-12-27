import { describe, expect, it, vi } from 'vitest'
import { handleApi } from './handler'
import { MemoryStore } from './store'
import { userIsPro } from './store'

function cookiePair(response: Response): string {
  const raw = response.headers.get('set-cookie') ?? ''
  return raw.split(';')[0] ?? ''
}

async function stripeHeader(secret: string, body: string, timestamp: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${body}`))
  const hex = [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `t=${timestamp},v1=${hex}`
}

async function signedInStore() {
  const store = new MemoryStore()
  const now = 1_700_000_000_000
  const signup = await handleApi(
    new Request('http://aegis-academy.test/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'ada@example.com', password: 'aegis-academy-pass-1' }),
    }),
    {},
    { store, now: () => now },
  )
  const me = (await signup.json()) as { user: { id: string; trialEligible?: boolean } }
  return { store, now, cookie: cookiePair(signup), userId: me.user.id, trialEligible: me.user.trialEligible }
}

function aegisSubscription(id: string, status: string, priceId: string) {
  return {
    id,
    status,
    items: { data: [{ price: { id: priceId } }] },
  }
}

function stripeCheckoutFetch(options: {
  priceType?: 'recurring' | 'one_time'
  priceLookupOk?: boolean
  subscriptionLookupOk?: boolean
  priorSubscriptions?: unknown[]
  checkoutBodies: string[]
}) {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url)
    if (path.includes('/v1/prices/')) {
      if (options.priceLookupOk === false) return new Response(JSON.stringify({ error: 'lookup_failed' }), { status: 500 })
      const type = options.priceType ?? 'recurring'
      return new Response(
        JSON.stringify({
          id: 'price_test',
          type,
          recurring: type === 'recurring' ? { interval: 'month', interval_count: 1 } : null,
        }),
        { status: 200 },
      )
    }
    if (path.includes('/v1/subscriptions?')) {
      if (options.subscriptionLookupOk === false) return new Response(JSON.stringify({ error: 'lookup_failed' }), { status: 500 })
      return new Response(JSON.stringify({ object: 'list', data: options.priorSubscriptions ?? [], has_more: false }), { status: 200 })
    }
    if (path.endsWith('/v1/customers')) {
      return new Response(JSON.stringify({ id: 'cus_123' }), { status: 200 })
    }
    if (path.includes('/v1/checkout/sessions')) {
      options.checkoutBodies.push(String(init?.body ?? ''))
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/test' }), { status: 200 })
    }
    return new Response(JSON.stringify({ error: 'unexpected' }), { status: 500 })
  })
}

describe('pro trial billing', () => {
  it('starts a 7-day trial that still collects a payment method on a first recurring checkout', async () => {
    const { store, now, cookie, trialEligible } = await signedInStore()
    expect(trialEligible).toBe(true)
    const checkoutBodies: string[] = []
    const response = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie },
        body: JSON.stringify({ priceId: 'monthly' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_MONTHLY: 'price_monthly',
      },
      { store, fetchImpl: stripeCheckoutFetch({ checkoutBodies }), now: () => now },
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: true, trial: true, charged: false })
    expect(checkoutBodies[0]).toContain('mode=subscription')
    expect(checkoutBodies[0]).toContain('subscription_data%5Btrial_period_days%5D=7')
    expect(checkoutBodies[0]).toContain('payment_method_collection=always')
  })

  it('does not add a trial to a one-time Stripe price', async () => {
    const { store, now, cookie } = await signedInStore()
    const checkoutBodies: string[] = []
    const response = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie },
        body: JSON.stringify({ priceId: 'semester' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_SEMESTER: 'price_semester',
      },
      { store, fetchImpl: stripeCheckoutFetch({ priceType: 'one_time', checkoutBodies }), now: () => now },
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: true, trial: false })
    expect(checkoutBodies[0]).not.toContain('trial_period_days')
    expect(checkoutBodies[0]).toContain('mode=subscription')
  })

  it('does not offer another trial after a previous subscription or a Stripe subscription history', async () => {
    const first = await signedInStore()
    const user = await first.store.findUserById(first.userId)
    expect(user).toBeTruthy()
    await first.store.updateUser(first.userId, {
      stripeCustomerId: 'cus_prior',
      stripeSubscriptionId: 'sub_prior',
      plan: 'free',
      planStatus: 'canceled',
      updatedAt: new Date(first.now).toISOString(),
    })
    const checkoutBodies: string[] = []
    const blocked = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie: first.cookie },
        body: JSON.stringify({ priceId: 'annual' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_ANNUAL: 'price_annual',
      },
      { store: first.store, fetchImpl: stripeCheckoutFetch({ checkoutBodies }), now: () => first.now },
    )
    expect(blocked.status).toBe(200)
    expect(await blocked.json()).toMatchObject({ trial: false })
    expect(checkoutBodies[0]).not.toContain('trial_period_days')

    const second = await signedInStore()
    await second.store.updateUser(second.userId, {
      stripeCustomerId: 'cus_history',
      updatedAt: new Date(second.now).toISOString(),
    })
    const historyBodies: string[] = []
    const history = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie: second.cookie },
        body: JSON.stringify({ priceId: 'monthly' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_MONTHLY: 'price_monthly',
      },
      {
        store: second.store,
        fetchImpl: stripeCheckoutFetch({
          checkoutBodies: historyBodies,
          priorSubscriptions: [aegisSubscription('sub_old', 'canceled', 'price_monthly')],
        }),
        now: () => second.now,
      },
    )
    expect(await history.json()).toMatchObject({ trial: false })
    expect(historyBodies[0]).not.toContain('trial_period_days')
  })

  it('grants Pro while Stripe reports trialing and drops it after cancel', async () => {
    const { store, now, cookie, userId } = await signedInStore()
    const trialPayload = JSON.stringify({
      id: 'evt_trial_1',
      type: 'customer.subscription.created',
      data: {
        object: {
          id: 'sub_trial',
          customer: 'cus_123',
          status: 'trialing',
          trial_end: 1_700_604_800,
          current_period_end: 1_700_604_800,
          metadata: { user_id: userId },
        },
      },
    })
    const trial = await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', trialPayload, now / 1000) },
        body: trialPayload,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish' },
      { store, now: () => now },
    )
    expect(trial.status).toBe(200)
    const trialingUser = await store.findUserById(userId)
    expect(trialingUser && userIsPro(trialingUser)).toBe(true)
    const me = await handleApi(new Request('http://aegis-academy.test/api/auth/me', { headers: { cookie } }), {}, { store, now: () => now })
    expect(await me.json()).toMatchObject({
      user: { plan: 'pro', planStatus: 'trialing', trialEligible: false, currentPeriodEnd: '2023-11-21T22:13:20.000Z' },
    })

    const cancelPayload = JSON.stringify({
      id: 'evt_trial_cancel',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_trial', customer: 'cus_123', status: 'canceled', metadata: { user_id: userId } } },
    })
    await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', cancelPayload, now / 1000) },
        body: cancelPayload,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish' },
      { store, now: () => now },
    )
    const canceled = await store.findUserById(userId)
    expect(canceled && userIsPro(canceled)).toBe(false)
    expect(canceled).toMatchObject({ plan: 'free', planStatus: 'canceled' })
  })

  it('stores trialing from the subscription even when checkout reports payment_status paid', async () => {
    const { store, now, cookie, userId } = await signedInStore()
    const payload = JSON.stringify({
      id: 'evt_checkout_trial_paid',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: userId,
          customer: 'cus_123',
          subscription: 'sub_123',
          payment_status: 'paid',
        },
      },
    })
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toContain('/v1/subscriptions/sub_123')
      return new Response(
        JSON.stringify({
          id: 'sub_123',
          status: 'trialing',
          trial_end: 1_700_604_800,
          current_period_end: 1_700_604_800,
        }),
        { status: 200 },
      )
    })
    const webhook = await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', payload, now / 1000) },
        body: payload,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish', STRIPE_SECRET_KEY: 'sk_test_placeholder' },
      { store, now: () => now, fetchImpl },
    )
    expect(webhook.status).toBe(200)
    const session = await handleApi(new Request('http://aegis-academy.test/api/auth/me', { headers: { cookie } }), {}, { store, now: () => now })
    expect(await session.json()).toMatchObject({
      user: { plan: 'pro', planStatus: 'trialing', currentPeriodEnd: '2023-11-21T22:13:20.000Z' },
    })
  })

  it('keeps trialing when checkout.session.completed arrives after subscription.created', async () => {
    const { store, now, cookie, userId } = await signedInStore()
    const created = JSON.stringify({
      id: 'evt_sub_created_first',
      type: 'customer.subscription.created',
      data: {
        object: {
          id: 'sub_123',
          customer: 'cus_123',
          status: 'trialing',
          trial_end: 1_700_604_800,
          current_period_end: 1_700_604_800,
          metadata: { user_id: userId },
        },
      },
    })
    await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', created, now / 1000) },
        body: created,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish' },
      { store, now: () => now },
    )
    const completed = JSON.stringify({
      id: 'evt_checkout_after_sub',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: userId,
          customer: 'cus_123',
          subscription: 'sub_123',
          payment_status: 'paid',
        },
      },
    })
    const webhook = await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', completed, now / 1000) },
        body: completed,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish' },
      { store, now: () => now },
    )
    expect(webhook.status).toBe(200)
    const session = await handleApi(new Request('http://aegis-academy.test/api/auth/me', { headers: { cookie } }), {}, { store, now: () => now })
    expect(await session.json()).toMatchObject({ user: { plan: 'pro', planStatus: 'trialing' } })
  })

  it('ignores Lumen subscriptions and incomplete Aegis checkouts when deciding trial eligibility', async () => {
    const { store, now, cookie } = await signedInStore()
    await store.updateUser((await store.findUserByEmail('ada@example.com'))!.id, {
      stripeCustomerId: 'cus_shared',
      updatedAt: new Date(now).toISOString(),
    })
    const checkoutBodies: string[] = []
    const response = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie },
        body: JSON.stringify({ priceId: 'monthly' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_MONTHLY: 'price_monthly',
        STRIPE_PRICE_ID_PRO_ANNUAL: 'price_annual',
      },
      {
        store,
        fetchImpl: stripeCheckoutFetch({
          checkoutBodies,
          priorSubscriptions: [
            aegisSubscription('sub_lumen', 'active', 'price_lumen_monthly'),
            aegisSubscription('sub_incomplete', 'incomplete', 'price_monthly'),
            aegisSubscription('sub_expired', 'incomplete_expired', 'price_annual'),
          ],
        }),
        now: () => now,
      },
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ trial: true })
    expect(checkoutBodies[0]).toContain('subscription_data%5Btrial_period_days%5D=7')
  })

  it('returns a retryable error when a trial eligibility lookup fails', async () => {
    const { store, now, cookie } = await signedInStore()
    const checkoutBodies: string[] = []
    const priceFail = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie },
        body: JSON.stringify({ priceId: 'monthly' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_MONTHLY: 'price_monthly',
      },
      { store, fetchImpl: stripeCheckoutFetch({ checkoutBodies, priceLookupOk: false }), now: () => now },
    )
    expect(priceFail.status).toBe(502)
    expect(await priceFail.json()).toMatchObject({ error: 'stripe_error', charged: false })
    expect(checkoutBodies).toEqual([])

    const listFail = await handleApi(
      new Request('http://aegis-academy.test/api/billing/checkout', {
        method: 'POST',
        headers: { cookie },
        body: JSON.stringify({ priceId: 'monthly' }),
      }),
      {
        STRIPE_SECRET_KEY: 'sk_test_placeholder',
        STRIPE_PRICE_ID_PRO_MONTHLY: 'price_monthly',
      },
      { store, fetchImpl: stripeCheckoutFetch({ checkoutBodies, subscriptionLookupOk: false }), now: () => now },
    )
    expect(listFail.status).toBe(502)
    expect(await listFail.json()).toMatchObject({ error: 'stripe_error', charged: false })
    expect(checkoutBodies).toEqual([])
  })

  it('retries the webhook instead of storing active when the subscription lookup fails', async () => {
    const { store, now, userId } = await signedInStore()
    const payload = JSON.stringify({
      id: 'evt_checkout_lookup_fail',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: userId,
          customer: 'cus_123',
          subscription: 'sub_123',
          payment_status: 'paid',
        },
      },
    })
    const webhook = await handleApi(
      new Request('http://aegis-academy.test/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': await stripeHeader('whsec_liveish', payload, now / 1000) },
        body: payload,
      }),
      { STRIPE_WEBHOOK_SECRET: 'whsec_liveish', STRIPE_SECRET_KEY: 'sk_test_placeholder' },
      {
        store,
        now: () => now,
        fetchImpl: vi.fn(async () => new Response(JSON.stringify({ error: 'nope' }), { status: 500 })),
      },
    )
    expect(webhook.status).toBe(500)
    expect(await store.findUserById(userId)).toMatchObject({ plan: 'free', planStatus: 'none' })
  })
})
