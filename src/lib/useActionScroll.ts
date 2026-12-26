import { useEffect, type RefObject } from 'react'
import { afterLayout, scrollActionIntoView, scrollPageToTop } from './scroll'

export function useRevealAction(active: boolean, ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!active) return
    return afterLayout(() => {
      scrollActionIntoView(ref.current)
    })
  }, [active, ref])
}

export function useScrollPageTop(token: string | number, enabled = true): void {
  useEffect(() => {
    if (!enabled) return
    scrollPageToTop()
  }, [token, enabled])
}
