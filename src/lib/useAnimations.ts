import { useEffect, useState } from 'react'
import {
  applyAnimationsPreference,
  readAnimationsPreference,
  subscribeAnimations,
  writeAnimationsPreference,
} from './animations'
import { prefersReducedMotion } from './scroll'

export function useAnimationsPreference(): {
  enabled: boolean
  motion: boolean
  setEnabled: (enabled: boolean) => void
} {
  const [enabled, setEnabledState] = useState(() => readAnimationsPreference())
  const [reduced, setReduced] = useState(() => prefersReducedMotion())

  useEffect(() => {
    applyAnimationsPreference()
    const sync = () => {
      setEnabledState(readAnimationsPreference())
      setReduced(prefersReducedMotion())
    }
    const unsubscribe = subscribeAnimations(sync)
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMedia = () => setReduced(media.matches)
    media.addEventListener('change', onMedia)
    window.addEventListener('storage', sync)
    return () => {
      unsubscribe()
      media.removeEventListener('change', onMedia)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return {
    enabled,
    motion: enabled && !reduced,
    setEnabled: writeAnimationsPreference,
  }
}
