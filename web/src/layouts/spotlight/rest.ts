import { useEffect, useRef, type FocusEvent } from "react"
import { create } from "zustand"
import { isTv } from "@/lib/device"
import { useApp } from "@/lib/store"

/** The tab that opened because focus rested on it: its own copy on the new page takes the focus, so the remote can go on along the bar. */
export const useRested = create<{ tab?: string }>(() => ({}))

/** Settings > Navigation > Open tabs and categories (off by default: OK opens a tab or a category): resting on one for `ms` opens it. Keyboard and remote focus only, never a click's. */
export function useRest(ms: number) {
  const on = useApp((s) => !!s.settings.pickOnFocus)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (open: () => void) => on ? {
    onFocus: (e: FocusEvent<HTMLElement>) => {
      const el = e.currentTarget
      clearTimeout(timer.current)
      if (isTv || el.matches(":focus-visible")) timer.current = window.setTimeout(() => { if (document.activeElement === el) open() }, ms)
    },
    onBlur: () => clearTimeout(timer.current),
  } : {}
}
