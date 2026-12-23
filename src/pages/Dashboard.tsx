import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CertBadge, Pill, inkBtn, primaryBtn, secondaryBtn, sourceKey } from '../components/ui'
import { t } from '../i18n'
import { freeDeckUsage } from '../lib/limits'
import { cx } from '../lib/cx'
import { useApp } from '../state/AppState'
import { fetchMe } from '../lib/accountApi'
import { greetingKey, todayISO, visibleStreak } from '../lib/dates'
import { calculateReadiness } from '../lib/readiness'
import { ensurePack } from '../lib/studyPack'
import { uid } from '../lib/ids'
import { toMissed } from '../lib/missed'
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
  const questionOptions = app.decks.flatMap((deck) =>
    ensurePack(deck).examQuestions.map((question) => ({ deck, question })),
  )
  const daySeed = Number(today.replaceAll('-', '')) || 1
  const questionOfDay = questionOptions.length > 0
    ? questionOptions[daySeed % questionOptions.length]
    : null
  const qodKey = `aegis-academy:qod:${today}`
  const [qodPicked, setQodPicked] = useState<string | null>(() => {
    if (!questionOfDay) return null
    try {
      const stored = JSON.parse(localStorage.getItem(qodKey) ?? 'null') as { questionId?: string; choiceId?: string } | null
      return stored?.questionId === questionOfDay.question.id ? stored.choiceId ?? null : null
    } catch {
      return null
    }
  })
  const answerQod = (choiceId: string) => {
    if (!questionOfDay || qodPicked) return
    const correct = choiceId === questionOfDay.question.correctChoiceId
    setQodPicked(choiceId)
    try {
      localStorage.setItem(qodKey, JSON.stringify({ questionId: questionOfDay.question.id, choiceId }))
    } catch {
      // The in-memory answer still completes the daily question for this session.
    }
    app.recordOutcome({
      quiz: {
        id: uid('qod'),
        deckId: questionOfDay.deck.id,
        correct: correct ? 1 : 0,
        total: 1,
        durationMs: 0,
        createdAt: new Date().toISOString(),
      },
      addMissed: correct ? [] : [toMissed(questionOfDay.deck.id, questionOfDay.question, new Date().toISOString())],
      clearMissed: correct ? [{ deckId: questionOfDay.deck.id, questionId: questionOfDay.question.id }] : [],
    })
  }
  const readinessRows = app.decks.map((deck) => {
    const pack = ensurePack(deck)
    return calculateReadiness({
      examAttempts: (app.progress.examAttempts ?? []).filter((attempt) => attempt.deckId === deck.id),
      quizAttempts: app.progress.quizAttempts.filter((attempt) => attempt.deckId === deck.id),
      bankTopics: [...new Set(pack.examQuestions.map((question) => question.topic))],
      missedOpen: (app.progress.missed ?? []).filter((item) => item.deckId === deck.id).length,
      missedCleared: (app.progress.masteredIds ?? []).filter((id) => id.startsWith(`${deck.id}:`)).length,
    }).score
  })
  const overallReadiness = readinessRows.length === 0
    ? 0
    : Math.round(readinessRows.reduce((sum, score) => sum + score, 0) / readinessRows.length)
  return (
    <div data-testid="dashboard" className="space-y-4 sm:space-y-6">
      {checkout === 'success' ? <p className="banner banner-ok">{t(app.locale, 'billingSuccess')}</p> : null}
      {checkout === 'cancel' ? <p className="banner banner-warn">{t(app.locale, 'billingCancel')}</p> : null}

      <div className="dashboard-layout min-w-0 space-y-4">
        <section className="dashboard-hero">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{greeting}</p>
          <h1 className="display mt-1 text-3xl sm:text-4xl">{greetingName}</h1>
        </section>

        <section className="grid gap-3 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
          <article className="rounded-3xl border border-line bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t(app.locale, 'readinessOverall')}</p>
            <div className="mt-2 flex items-end gap-2">
              <p className="font-display text-4xl">{overallReadiness}%</p>
              <p className="pb-1 text-sm font-semibold text-muted">{t(app.locale, 'readinessTitle')}</p>
            </div>
          </article>

          <article className="rounded-3xl border border-line bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{t(app.locale, 'questionOfDay')}</p>
            {questionOfDay ? (
              <div className="mt-3">
                <p className="text-sm font-semibold leading-relaxed">{questionOfDay.question.prompt}</p>
                <div className="mt-3 grid gap-2">
                  {questionOfDay.question.choices.map((choice) => {
                    const revealed = qodPicked !== null
                    const isCorrect = choice.id === questionOfDay.question.correctChoiceId
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={revealed}
                        onClick={() => answerQod(choice.id)}
                        className={cx(
                          'rounded-xl border border-line px-3 py-2 text-left text-sm',
                          revealed && isCorrect && 'border-pine bg-pine-soft',
                          revealed && choice.id === qodPicked && !isCorrect && 'border-ember bg-rose',
                        )}
                      >
                        {choice.text}
                      </button>
                    )
                  })}
                </div>
                {qodPicked ? (
                  <p className={cx('mt-3 text-sm font-semibold', qodPicked === questionOfDay.question.correctChoiceId ? 'text-pine' : 'text-ember')}>
                    {qodPicked === questionOfDay.question.correctChoiceId ? t(app.locale, 'qodCorrect') : t(app.locale, 'qodWrong')}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">{t(app.locale, 'qodEmpty')}</p>
            )}
          </article>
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
