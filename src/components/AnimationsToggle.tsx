/**
 * Module overview: Small control for enabling or disabling interface animations while respecting the user's motion preference.
 */

import { ANIMATIONS_ENABLED } from '../lib/animations'
import { useAnimationsPreference } from '../lib/useAnimations'
import { t } from '../i18n'
import { useApp } from '../state/AppState'
import { cx } from '../lib/cx'

export function AnimationsToggle({ compact = false, collapsed = false }: { compact?: boolean; collapsed?: boolean }) {
  const app = useApp()
  const { enabled, setEnabled } = useAnimationsPreference()

  if (!ANIMATIONS_ENABLED) return null

  const stateLabel = enabled ? t(app.locale, 'animationsOn') : t(app.locale, 'animationsOff')

  return (
    <div className={cx('animations-toggle', compact && 'animations-toggle-compact')}>
      {compact ? null : (
        <div>
          <p className="text-sm font-semibold">{t(app.locale, 'animationsTitle')}</p>
          <p className="mt-1 text-sm text-muted">{t(app.locale, 'animationsHint')}</p>
        </div>
      )}
      <button
        type="button"
        className={cx('btn btn-secondary', compact && 'w-full')}
        aria-pressed={enabled}
        aria-label={`${t(app.locale, 'animationsTitle')}: ${stateLabel}`}
        onClick={() => setEnabled(!enabled)}
      >
        {collapsed ? (
          <span aria-hidden="true">{enabled ? 'ON' : 'OFF'}</span>
        ) : compact ? (
          <>
            <span>{t(app.locale, 'animationsTitle')}</span>
            <span>{stateLabel}</span>
          </>
        ) : (
          stateLabel
        )}
      </button>
    </div>
  )
}
