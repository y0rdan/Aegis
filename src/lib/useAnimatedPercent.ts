import { useEffect, useRef, useState } from 'react'
import { clampDialPercent } from './dials'

const DURATION_MS = 900

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3
}

/** Counts from the current displayed value to `target`. Jumps immediately when motion is off. */
export function useAnimatedNumber(target: number, animate: boolean, durationMs = DURATION_MS): number {
  const rounded = Number.isFinite(target) ? Math.round(target) : 0
  const [value, setValue] = useState(() => (animate ? 0 : rounded))
  const valueRef = useRef(value)
  valueRef.current = value

  useEffect(() => {
    if (!animate) {
      setValue(rounded)
      return
    }

    const from = valueRef.current
    if (from === rounded) return

    const started = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / durationMs)
      setValue(Math.round(from + (rounded - from) * easeOutCubic(t)))
      if (t < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [animate, durationMs, rounded])

  return animate ? value : rounded
}

/** Counts from the current displayed value to `target`. Jumps immediately when motion is off. */
export function useAnimatedPercent(target: number, animate: boolean): number {
  return useAnimatedNumber(clampDialPercent(target), animate)
}
