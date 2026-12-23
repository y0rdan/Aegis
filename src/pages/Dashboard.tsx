import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CertBadge, Pill, inkBtn, primaryBtn, secondaryBtn, sourceKey } from '../components/ui'
import { t } from '../i18n'
import { freeDeckUsage } from '../lib/limits'
import { cx } from '../lib/cx'
import { useApp } from '../state/AppState'
import { fetchMe } from '../lib/accountApi'
import { ensurePack } from '../lib/studyPack'
import { addDays, greetingKey, todayISO, visibleStreak } from '../lib/dates'
import type { Deck } from '../types'


function deckProgress(deck: Deck, progress: { examAttempts?: { deckId: string | null }[]; quizAttempts: { deckId: string | null }[]; masteredIds?: string[] }, today: string) {
  const due = deck.cards.filter((card) => card.due <= today).length
  const studied = (progress.masteredIds ?? []).filter((id) => id.startsWith(`${deck.id}:`)).length
  const attempts = [...(progress.examAttempts ?? []), ...progress.quizAttempts].filter((attempt) => attempt.deckId === deck.id).length
  return { due, studied, attempts }
}

export function Dashboard() {
  const app = useApp()
  const [params, setParams] = useSearchParams()
  const checkout = params.get('checkout')
  useEffect(() => {
    if (checkout !== 'success') return
    if (app.plan === 'pro') {
      setParams((current) => {
        const next = new URLSearchParams(current)
        next.delete('checkout')
        return next
      }, { replace: true })
      return
    }
    let attempts = 0
    const interval = window.setInterval(() => {
      attempts += 1
      void fetchMe().then((account) => {
        if (account?.plan === 'pro' && ['active', 'trialing', 'past_due'].includes(account.planStatus)) {
          window.clearInterval(interval)
          app.reload()
          setParams((current) => {
            const next = new URLSearchParams(current)
            next.delete('checkout')
            return next
          }, { replace: true })
        } else if (attempts >= 10) {
          window.clearInterval(interval)
        }
      })
    }, 1_500)
    return () => window.clearInterval(interval)
  }, [checkout, app.plan])
  const today = todayISO()
  const streak = visibleStreak(app.progress, today)
  const longest = Math.max(app.progress.longestStreak ?? 0, app.progress.streak, streak)
  const usage = freeDeckUsage(app.decks)
  const studiedToday = app.progress.lastStudyDate === today
  const greetingName = app.session.email
    ? app.session.email.split('@')[0].replace(/[._-]+/g, ' ')
    : t(app.locale, 'guest')
  const greeting = t(app.locale, greetingKey(new Date().getHours()))
  const dayDate = new Date(`${today}T12:00:00`)
  const mondayOffset = (dayDate.getDay() + 6) % 7
  const calendarStart = addDays(today, -mondayOffset)
  const calendarDays = Array.from({ length: 14 }, (_, index) => addDays(calendarStart, index))
  const monthLabel = new Intl.DateTimeFormat(app.locale, { month: 'long', year: 'numeric' }).format(dayDate)
  const questionOptions = app.decks.flatMap((deck) =>
    ensurePack(deck).examQuestions.map((question) => ({ deck, question })),
  )
  const daySeed = Number(today.replaceAll('-', '')) || 1
  const questionOfDay = questionOptions.length > 0
    ? questionOptions[daySeed % questionOptions.length]
    : null
  return (
    <div data-testid="dashboard" className="space-y-4 sm:space-y-6">
      {checkout === 'success' ? <p className="banner banner-ok">{t(app.locale, 'billingSuccess')}</p> : null}
      {checkout === 'cancel' ? <p className="banner banner-warn">{t(app.locale, 'billingCancel')}</p> : null}

      <div className="dashboard-layout grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(19rem,.75fr)]">
        <div className="min-w-0 space-y-4">
          <section className="dashboard-hero">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{greeting}</p>
                <h1 className="display mt-1 text-3xl sm:text-4xl">{greetingName}</h1>
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="text-ember">◆</span>
                {streak} {t(app.locale, 'statStreak')}
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 border-b border-line text-sm">
              <button type="button" className="dashboard-tab dashboard-tab-active">{t(app.locale, 'dashboardAll')}</button>
              <button type="button" className="dashboard-tab" onClick={() => document.getElementById('question-of-day')?.scrollIntoView({ behavior: 'smooth' })}>
                {t(app.locale, 'dashboardQod')}
              </button>
            </div>
          </section>

          <section className="dashboard-card rounded-3xl border border-line bg-card p-3 sm:p-4" aria-label={monthLabel}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold capitalize">{monthLabel}</p>
              <p className="text-xs font-semibold text-muted">{streak} {t(app.locale, 'dayStreak', { count: streak })}</p>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
                <span key={`weekday-${index}`} className="py-1 text-[10px] font-semibold uppercase text-muted">{day}</span>
              ))}
              {calendarDays.map((date) => {
                const isToday = date === today
                const studied = app.progress.lastStudyDate === date
                return (
                  <span
                    key={date}
                    className={cx(
                      'dashboard-day mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-semibold',
                      studied && 'dashboard-day-studied',
                      isToday && 'dashboard-day-today',
                    )}
                  >
                    {Number(date.slice(-2))}
                  </span>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-3 border-t border-line pt-3 text-xs text-muted">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />{t(app.locale, 'calendarToday')}</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-pine" />{t(app.locale, 'calendarStudied')}</span>
            </div>
          </section>

          <section className="grid grid-cols-3 gap-2" aria-label={t(app.locale, 'statStreak')}>
            {[
              [t(app.locale, 'statStreak'), String(streak)],
              [t(app.locale, 'longestStreak'), String(longest)],
              [t(app.locale, studiedToday ? 'todayGoalDone' : 'todayGoalOpen'), studiedToday ? '✓' : '—'],
            ].map(([label, value]) => (
              <article key={label} className="rounded-2xl border border-line bg-card px-2 py-3 text-center sm:px-4">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
                <p className="mt-1 font-display text-2xl">{value}</p>
              </article>
            ))}
          </section>

          <section>
            <div className="mb-2 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl sm:text-2xl">{t(app.locale, 'quizModes')}</h2>
              </div>
              <button type="button" className="text-xs font-semibold text-primary" onClick={() => app.openUpgrade()}>
                {t(app.locale, 'quizSettings')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Link to="/review" className="dashboard-mode"><span>10</span><strong>{t(app.locale, 'quickTen')}</strong></Link>
              <Link to="/exam" className="dashboard-mode"><span>◎</span><strong>{t(app.locale, 'timedQuiz')}</strong></Link>
              <Link to="/drills" className="dashboard-mode"><span>↟</span><strong>{t(app.locale, 'levelUp')}</strong></Link>
              <Link to="/drills" className="dashboard-mode"><span>▧</span><strong>{t(app.locale, 'weakestSubject')}</strong></Link>
              <Link to="/drills" className="dashboard-mode"><span>×</span><strong>{t(app.locale, 'missedTitle')}</strong></Link>
              <Link to="/create" className="dashboard-mode"><span>✎</span><strong>{t(app.locale, 'buildOwn')}</strong></Link>
            </div>
          </section>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-xl sm:text-2xl">{t(app.locale, 'yourDecks')}</h2>
                <p className="mt-1 text-xs font-semibold text-muted">
                  {app.plan === 'pro' ? t(app.locale, 'proUsage') : t(app.locale, 'freeUsage', usage)}
                </p>
              </div>
              <Link to="/create" className={inkBtn}>{t(app.locale, 'newDeck')}</Link>
            </div>
            {app.decks.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-line bg-card/70 px-4 py-5">
                <h3 className="font-display text-xl">{t(app.locale, 'emptyTitle')}</h3>
                <p className="mt-1 max-w-md text-sm text-muted">{t(app.locale, 'emptyBody')}</p>
                <button type="button" className={cx(secondaryBtn, 'mt-3')} onClick={() => void app.resetDemo()}>
                  {t(app.locale, 'restore')}
                </button>
              </div>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {app.decks.slice(0, 4).map((deck) => (
                  <DeckCard key={deck.id} deck={deck} today={today} />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside id="question-of-day" className="dashboard-qod min-w-0">
          <div className="rounded-3xl border border-line bg-card p-4 sm:p-5 xl:sticky xl:top-24">
            <div className="text-center">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-line text-primary">▣</span>
              <p className="mt-2 text-sm font-semibold">{t(app.locale, 'questionOfDay')}</p>
            </div>
            {questionOfDay ? (
              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{questionOfDay.deck.cert || questionOfDay.deck.title}</p>
                <h2 className="mt-3 text-base font-semibold leading-relaxed sm:text-lg">{questionOfDay.question.prompt}</h2>
                <div className="mt-4 grid gap-2">
                  {questionOfDay.question.choices.slice(0, 3).map((choice) => (
                    <Link
                      key={choice.id}
                      to={`/deck/${questionOfDay.deck.id}/exam`}
                      className="rounded-xl border border-line bg-paper/40 px-3 py-2 text-sm leading-snug hover:border-primary"
                    >
                      {choice.text}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-5 text-center text-sm leading-relaxed text-muted">{t(app.locale, 'qodEmpty')}</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

function DeckCard({ deck, today }: { deck: Deck; today: string }) {
  const app = useApp()
  const [menu, setMenu] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(deck.title)
  const [confirming, setConfirming] = useState(false)
  const progress = deckProgress(deck, app.progress, today)

  const exportDeck = () => {
    const blob = new Blob([JSON.stringify(deck, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${deck.title.replace(/\s+/g, '-').toLowerCase()}.json`
    link.click()
    URL.revokeObjectURL(url)
    setMenu(false)
  }

  return (
    <article className="deck-card flex flex-col rounded-3xl border border-line bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <CertBadge code={deck.cert} />
          </div>
          <h3 className="mt-2 font-display text-3xl leading-tight">
            <Link to={`/deck/${deck.id}`} className="hover:text-ember">{deck.title}</Link>
          </h3>
          {deck.source === 'test' ? <Pill className="mt-2 bg-gold-soft text-ink">{t(app.locale, 'testDeckLabel')}</Pill> : null}
        </div>
        <div className="relative">
          <button type="button" className="btn btn-secondary btn-compact" aria-expanded={menu} onClick={() => setMenu((value) => !value)}>
            {t(app.locale, 'moreActions')}
          </button>
          {menu ? (
            <div className="absolute right-0 z-10 mt-2 w-44 rounded-2xl border border-line bg-card p-2 shadow-lg">
              <button type="button" className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-paper" onClick={() => { setRenaming(true); setMenu(false) }}>
                {t(app.locale, 'renameDeck')}
              </button>
              <button type="button" className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-paper" onClick={exportDeck}>
                {t(app.locale, 'exportDeck')}
              </button>
              <button type="button" className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-ember hover:bg-paper" onClick={() => { setConfirming(true); setMenu(false) }}>
                {t(app.locale, 'deleteDeck')}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <p className="mt-3 text-sm font-medium">{t(app.locale, 'cardsCount', { count: deck.cards.length })}</p>
      <p className="mt-1 text-sm text-muted">{t(app.locale, 'deckProgress', { due: progress.due, cards: deck.cards.length })}</p>
      <Link to={deck.source === 'test' ? `/deck/${deck.id}/exam` : `/deck/${deck.id}/study`} className={cx(primaryBtn, 'mt-4')}>
        {t(app.locale, 'studyNow')}
      </Link>
      {renaming ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void app.renameDeck(deck.id, title).then(() => setRenaming(false))
          }}
        >
          <input className="min-w-0 flex-1 rounded-2xl border border-line px-3 py-2" value={title} onChange={(event) => setTitle(event.target.value)} />
          <button type="submit" className={secondaryBtn}>{t(app.locale, 'saveRename')}</button>
        </form>
      ) : null}
      {confirming ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span>{t(app.locale, 'confirmDelete')}</span>
          <button type="button" className="font-semibold text-ember" onClick={() => void app.deleteDeck(deck.id)}>{t(app.locale, 'confirm')}</button>
          <button type="button" className="font-semibold" onClick={() => setConfirming(false)}>{t(app.locale, 'cancel')}</button>
        </div>
      ) : null}
      <span className="sr-only">{t(app.locale, sourceKey(deck.source))}</span>
    </article>
  )
}
