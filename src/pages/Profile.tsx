import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimationsToggle } from '../components/AnimationsToggle'
import { fieldClass, primaryBtn, secondaryBtn } from '../components/ui'
import { t } from '../i18n'
import { fetchMe, openPortal, updateAccount, type AccountUser } from '../lib/accountApi'
import { isNativeIos } from '../lib/nativeApp'
import { useApp } from '../state/AppState'

export function Profile() {
  const app = useApp()
  const [user, setUser] = useState<AccountUser | null>(null)
  const [email, setEmail] = useState(app.session.email ?? '')
  const [password, setPassword] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    void fetchMe().then((account) => {
      setUser(account)
      setEmail(account?.email ?? app.session.email ?? '')
    })
  }, [app.session.email])

  if (app.session.mode !== 'account') {
    return (
      <div className="profile-page page-stack" data-testid="profile-page">
        <section className="notebook profile-card">
          <p className="profile-kicker">{t(app.locale, 'account')}</p>
          <h1 className="display mt-2 text-3xl">{t(app.locale, 'profileTitle')}</h1>
          <p className="mt-4 text-sm leading-relaxed text-muted">{t(app.locale, 'authIntro')}</p>
          <button type="button" className={`${primaryBtn} btn-block mt-6`} onClick={() => app.openAuth('signin')}>
            {t(app.locale, 'signIn')}
          </button>
          {!isNativeIos() ? (
            <button type="button" className={`${secondaryBtn} btn-block mt-3`} data-testid="profile-upgrade" onClick={() => app.openUpgrade()}>
              {t(app.locale, 'profileUpgrade')}
            </button>
          ) : null}
        </section>
        <section className="notebook profile-card">
          <AnimationsToggle />
        </section>
      </div>
    )
  }

  const isPro = user?.plan === 'pro' && ['active', 'trialing', 'past_due'].includes(user.planStatus)
  const isTrial = isPro && user?.planStatus === 'trialing'
  const accountEmail = user?.email || app.session.email || email
  const save = async () => {
    setBusy(true)
    setMessage('')
    const result = await updateAccount({ email, password, currentPassword })
    setBusy(false)
    if (!result.ok) {
      setMessage(result.error === 'email_taken'
        ? t(app.locale, 'authTaken')
        : result.error === 'weak_password'
          ? t(app.locale, 'authWeak')
          : t(app.locale, 'authGeneric'))
      return
    }
    setUser(result.user ?? user)
    setPassword('')
    setCurrentPassword('')
    setMessage(t(app.locale, 'profileSaved'))
    app.reload()
  }

  const manageBilling = async () => {
    setBusy(true)
    if (!isPro) {
      app.openUpgrade()
      setBusy(false)
      return
    }
    const result = await openPortal()
    setBusy(false)
    if (result.ok) window.location.assign(result.url)
  }

  return (
    <div className="profile-page page-stack" data-testid="profile-page">
      <header className="profile-hero">
        <p className="profile-kicker">{t(app.locale, 'account')}</p>
        <h1 className="display mt-2 text-4xl">{t(app.locale, 'profileTitle')}</h1>
        {accountEmail ? (
          <p className="profile-email">{t(app.locale, 'signedInLine', { email: accountEmail })}</p>
        ) : null}
      </header>

      <section className="notebook profile-card">
        <h2 className="profile-section-title">{t(app.locale, 'profileMembership')}</h2>
        <dl className="profile-status-grid">
          <div className="profile-stat">
            <dt>{t(app.locale, 'profileStatus')}</dt>
            <dd>{isTrial ? t(app.locale, 'profileMemberTrial') : isPro ? t(app.locale, 'profileMemberPro') : t(app.locale, 'profileMemberFree')}</dd>
          </div>
          {isPro ? (
            <div className="profile-stat">
              <dt>{t(app.locale, isTrial ? 'profileTrialEnds' : 'profileRenewal')}</dt>
              <dd>
                {user?.currentPeriodEnd ? new Date(user.currentPeriodEnd).toLocaleDateString(app.locale) : user?.planStatus ?? ''}
              </dd>
            </div>
          ) : null}
          {isPro ? (
            <div className="profile-stat profile-stat-wide">
              <dt>{t(app.locale, 'createProModel')}</dt>
              <dd>{t(app.locale, 'profileProModel')}</dd>
            </div>
          ) : null}
        </dl>
        {isNativeIos() ? (
          <p className="profile-help">{t(app.locale, 'nativeBillingBody')}</p>
        ) : (
          <div className="profile-membership-actions">
            <p className="profile-help">{t(app.locale, 'profileCancelHint')}</p>
            <button type="button" className={`${primaryBtn} btn-block`} data-testid={isPro ? 'profile-manage-billing' : 'profile-upgrade'} onClick={() => void manageBilling()} disabled={busy}>
              {isPro ? t(app.locale, 'profileManageBilling') : t(app.locale, 'profileUpgrade')}
            </button>
          </div>
        )}
      </section>

      <section className="notebook profile-card">
        <AnimationsToggle />
      </section>

      <section className="notebook profile-card">
        <h2 className="profile-section-title">{t(app.locale, 'profileDetails')}</h2>
        <div className="profile-form">
          <label className="block">
            <span className="text-sm font-semibold">{t(app.locale, 'profileEmail')}</span>
            <input className={`${fieldClass} mt-2`} type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">{t(app.locale, 'profilePassword')}</span>
            <input className={`${fieldClass} mt-2`} type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            <span className="mt-2 block text-sm leading-relaxed text-muted">{t(app.locale, 'profilePasswordOptional')}</span>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">{t(app.locale, 'profileCurrentPassword')}</span>
            <input className={`${fieldClass} mt-2`} type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </label>
          {message ? <p className="banner banner-ok text-sm font-semibold" role="status">{message}</p> : null}
          <button type="button" className={`${primaryBtn} btn-block`} onClick={() => void save()} disabled={busy || !email || !currentPassword}>
            {busy ? t(app.locale, 'authWorking') : t(app.locale, 'profileSave')}
          </button>
        </div>
      </section>

      <section className="notebook profile-card profile-actions">
        <h2 className="profile-section-title">{t(app.locale, 'profileActions')}</h2>
        <button
          type="button"
          className={`${secondaryBtn} btn-block profile-sign-out`}
          onClick={() => void app.signOutAccount()}
        >
          {t(app.locale, 'profileSignOut')}
        </button>
        <Link className={`${secondaryBtn} btn-block`} to="/legal/terms">{t(app.locale, 'terms')}</Link>
      </section>
    </div>
  )
}
