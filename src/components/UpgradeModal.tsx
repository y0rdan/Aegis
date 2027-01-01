/**
 * Module overview: Subscription upgrade modal. It presents plan options and connects user actions to the checkout or upgrade flow.
 */

import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { fetchMe, openPortal, startCheckout } from '../lib/accountApi'
import { isNativeIos } from '../lib/nativeApp'
import { DEFAULT_PRICE_ID, priceCards, type PriceId } from '../lib/pricing'
import { useApp } from '../state/AppState'
import { CheckIcon, primaryBtn, secondaryBtn } from './ui'
import { cx } from '../lib/cx'

const features = ['proFeature1', 'proFeature2', 'proFeature5', 'proFeature3', 'proFeature4'] as const

export function UpgradeModal() {
  const {
    upgradeOpen,
    upgradePrice,
    resumeCheckout,
    closeUpgrade,
    locale,
    plan,
    session,
    openAuth,
    rememberCheckout,
    clearResumeCheckout,
  } = useApp()
  const [trialEligible, setTrialEligible] = useState(true)
  const [selected, setSelected] = useState<PriceId>(upgradePrice || DEFAULT_PRICE_ID)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resumedRef = useRef(false)

  const checkout = async (priceId: PriceId = selected) => {
    if (isNativeIos()) return
    if (session.mode !== 'account') {
      rememberCheckout(priceId)
      closeUpgrade()
      openAuth('signin')
      return
    }
    setBusy(true)
    setNote(null)
    if (plan === 'pro' && session.mode === 'account') {
      const portal = await openPortal()
      setBusy(false)
      if (portal.ok) {
        window.location.assign(portal.url)
        return
      }
      setNote(t(locale, portal.error === 'billing_disabled' ? 'billingDisabled' : 'authGeneric'))
      return
    }
    const result = await startCheckout(priceId)
    setBusy(false)
    if (result.ok) {
      window.location.assign(result.url)
      return
    }
    if (result.error === 'unauthorized') {
      rememberCheckout(priceId)
      closeUpgrade()
      openAuth('signin')
      return
    }
    setNote(
      t(
        locale,
        result.error === 'price_unavailable' ? 'priceUnavailable' : result.error === 'retry' || result.error === 'failed' ? 'billingRetry' : 'billingDisabled',
      ),
    )
  }

  useEffect(() => {
    if (!upgradeOpen) {
      resumedRef.current = false
      return
    }
    setSelected(upgradePrice || DEFAULT_PRICE_ID)
    setNote(null)
    if (session.mode === 'account') {
      void fetchMe().then((account) => {
        setTrialEligible(account?.trialEligible !== false)
      })
    } else {
      setTrialEligible(true)
    }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeUpgrade()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [upgradeOpen, upgradePrice, closeUpgrade, session.mode])

  useEffect(() => {
    if (!upgradeOpen || !resumeCheckout || resumedRef.current) return
    if (isNativeIos()) {
      clearResumeCheckout()
      closeUpgrade()
      return
    }
    if (session.mode !== 'account') return
    if (plan === 'pro') {
      clearResumeCheckout()
      closeUpgrade()
      return
    }
    resumedRef.current = true
    clearResumeCheckout()
    void checkout(upgradePrice || selected)
  }, [upgradeOpen, resumeCheckout, session.mode, plan, upgradePrice, selected, clearResumeCheckout, closeUpgrade])

  if (!upgradeOpen) return null

  if (isNativeIos()) {
    return (
      <div className="modal-scrim fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={closeUpgrade}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upgrade-title"
          className="modal-sheet page-stack w-full max-w-md rounded-[1.75rem] bg-card p-4 shadow-2xl sm:p-5"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id="upgrade-title" className="text-xs font-semibold uppercase tracking-[0.16em] text-ember">
                {t(locale, 'nativeBillingTitle')}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(locale, 'nativeBillingBody')}</p>
            </div>
            <button type="button" className={secondaryBtn} onClick={closeUpgrade}>
              {t(locale, 'close')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-scrim fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={closeUpgrade}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-title"
        className="modal-sheet page-stack w-full max-w-md rounded-[1.75rem] bg-card p-4 shadow-2xl sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p id="upgrade-title" className="text-xs font-semibold uppercase tracking-[0.16em] text-ember">
              {t(locale, 'modalTitle')}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(locale, 'modalBody')}</p>
            {trialEligible && plan !== 'pro' ? (
              <p className="mt-2 text-sm font-semibold text-ink">{t(locale, 'trialNote')}</p>
            ) : null}
          </div>
          <button type="button" className={secondaryBtn} onClick={closeUpgrade}>
            {t(locale, 'close')}
          </button>
        </div>
        <div className="stagger-list mt-4 space-y-2" role="listbox" aria-label={t(locale, 'pricingTitle')}>
          {priceCards(locale).map((item) => {
            const active = selected === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                data-testid={`modal-price-${item.id}`}
                className={cx(
                  'price-card w-full rounded-2xl border px-3 py-2.5 text-left',
                  item.highlight ? 'border-ember bg-rose/50' : 'border-line bg-paper/40',
                  active && 'ring-2 ring-ember',
                )}
                onClick={() => setSelected(item.id)}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">
                    {item.name}
                    {item.badge ? (
                      <span className="ml-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-primary">
                        {item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="font-display text-xl leading-none">
                    {item.amount}
                    <span className="ml-1 font-sans text-sm text-muted">{item.cadence}</span>
                  </span>
                </span>
                <span className="mt-1 block text-sm text-muted">{item.note === item.cadence ? item.detail : item.note}</span>
              </button>
            )
          })}
        </div>
        <ul className="mt-3 space-y-1.5 text-sm">
          {features.map((key) => (
            <li key={key} className="flex gap-2">
              <CheckIcon />
              <span>{t(locale, key)}</span>
            </li>
          ))}
        </ul>
        {note ? (
          <p className="banner banner-error mt-4" role="alert">
            {note}
          </p>
        ) : null}
        <div className="mt-4 grid gap-2">
          <button type="button" className={`${primaryBtn} btn-block`} onClick={() => void checkout()} disabled={busy}>
            {busy
              ? t(locale, 'checkoutWorking')
              : plan === 'pro' && session.mode === 'account'
                ? t(locale, 'manageBilling')
                : trialEligible
                  ? t(locale, 'checkoutTrial')
                  : t(locale, 'checkout')}
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted" role="status">
          {t(locale, 'finePrint')}
        </p>
      </div>
    </div>
  )
}
