import { useEffect, useLayoutEffect, type RefObject } from "react"
import { useApp } from "@/lib/store"

/** Keeps <html data-motion="full|reduced|off"> in sync with Settings > Display > Motion. prefers-reduced-motion caps "full" at "reduced". Call once in App. */
export function useMotion() {
  const motion = useApp((s) => s.settings.motion)
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)")
    const apply = () => { document.documentElement.dataset.motion = q.matches && motion === "full" ? "reduced" : motion }
    apply()
    q.addEventListener("change", apply)
    return () => q.removeEventListener("change", apply)
  }, [motion])
}

/** Things may travel across the screen (Motion = Full). Reduced and off: they are simply where they belong. */
export const moving = () => document.documentElement.dataset.motion === "full"

const LEAVE = 200
/**
 * What closes goes out the way it came in: a copy of it, dead to keys and the pointer, plays the entrance back while the real one is already gone
 * (so focus, Back and the page under it never wait for an animation). Look: index.css ".leaving". Put it on the root of a dialog or of a page.
 */
export function useLeave(ref: RefObject<HTMLElement | null>, kind: "dialog" | "page" = "dialog") {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    return () => {
      if (!moving() || !el.getClientRects().length) return
      const c = el.cloneNode(true) as HTMLElement, at = el.getBoundingClientRect()
      const scrolled = [el, ...el.querySelectorAll<HTMLElement>("[data-vscroll], [data-scroll-x], .no-scrollbar, .rail, .under-top")].map((x) => [x.scrollTop, x.scrollLeft])
      const all = [c, ...c.querySelectorAll<HTMLElement>("*")]
      for (const x of all) for (const a of ["id", "data-modal", "data-nav", "data-autofocus", "data-nav-home", "data-page-content"]) x.removeAttribute(a)
      c.setAttribute("aria-hidden", "true")
      c.setAttribute("inert", "")
      c.classList.remove("m-fade", "page-enter")
      c.classList.add("leaving", `leaving-${kind}`)
      if (kind === "page") Object.assign(c.style, { position: "fixed", margin: "0", left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` })
      queueMicrotask(() => {
        if (el.isConnected) return // not gone after all (React's strict mode mounts twice)
        document.body.append(c)
        ;[c, ...c.querySelectorAll<HTMLElement>("[data-vscroll], [data-scroll-x], .no-scrollbar, .rail, .under-top")].forEach((x, i) => { const s = scrolled[i]; if (s?.[0] || s?.[1]) { x.scrollTop = s[0]; x.scrollLeft = s[1] } })
        setTimeout(() => c.remove(), LEAVE)
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
