import { useEffect, useRef, useState } from 'react'
import { clampDialPercent } from './dials'

const DURATION_MS = 900

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3
}

/** Counts from the current displayed value to `target`. Jumps immediately when motion is off. */
export function useAnimatedPercent(target: number, animate: boolean): number {
  const clamped = clampDialPercent(target)
  const [value, setValue] = useState(() => (animate ? 0 : clamped))
  const valueRef = useRef(value)
  valueRef.current = value

  useEffect(() => {
    if (!animate) {
      setValue(clamped)
      return
    }

    const from = valueRef.current
    if (from === clamped) return

    const started = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / DURATION_MS)
      setValue(Math.round(from + (clamped - from) * easeOutCubic(t)))
      if (t < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [animate, clamped])

  return animate ? value : clamped
}
