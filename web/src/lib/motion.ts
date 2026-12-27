import { useEffect, useLayoutEffect, type RefObject } from "react"
import { morphIn, morphOut } from "@/lib/morph"
import { useApp } from "@/lib/store"

/** Keeps <html data-motion="full|reduced|off"> in sync with Settings > Navigation > Motion. prefers-reduced-motion caps "full" at "reduced". Call once in App. */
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
const SCROLLS = "[data-vscroll], [data-scroll-x], .no-scrollbar, .rail, .under-top"
/** Leaves a copy of `el` behind, dead to keys and the pointer, that plays its entrance back and goes. Call it while `el` is still in the page. */
function leave(el: HTMLElement, kind: "dialog" | "page") {
  if (!moving() || !el.getClientRects().length) return
  const c = el.cloneNode(true) as HTMLElement, at = el.getBoundingClientRect(), parent = el.parentElement
  const scrolled = [el, ...el.querySelectorAll<HTMLElement>(SCROLLS)].map((x) => [x.scrollTop, x.scrollLeft])
  for (const x of [c, ...c.querySelectorAll<HTMLElement>("*")]) for (const a of ["id", "data-modal", "data-nav", "data-autofocus", "data-nav-home", "data-page-content"]) x.removeAttribute(a)
  const media = c.querySelectorAll<HTMLElement>("iframe, video, audio") // a copy would load and play again
  c.setAttribute("aria-hidden", "true")
  c.setAttribute("inert", "")
  c.classList.remove("m-fade", "page-enter")
  c.classList.add("leaving", `leaving-${kind}`)
  if (kind === "page") Object.assign(c.style, { position: "fixed", margin: "0", left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` })
  queueMicrotask(() => {
    if (el.isConnected) return // not gone after all (hidden under another page, or React's strict mode mounting twice)
    // a dialog stays where its styles are (and inside a fullscreen player); gone with its whole page, it is that page's to show
    const into = kind === "page" ? document.body : parent?.isConnected ? parent : null
    if (!into) return
    const list = [c, ...c.querySelectorAll<HTMLElement>(SCROLLS)]
    media.forEach((m) => m.remove())
    into.append(c)
    if (kind === "dialog") morphOut(el, c, LEAVE)?.()
    list.forEach((x, i) => { const p = scrolled[i]; if (p?.[0] || p?.[1]) { x.scrollTop = p[0]; x.scrollLeft = p[1] } })
    setTimeout(() => c.remove(), LEAVE)
  })
}

/**
 * A dialog grows out of what was pressed (lib/morph.ts), and what closes goes out the way it came in, while the real one is already gone, so focus, Back and the page under it never wait for an animation.
 * Look: index.css ".leaving". For the root of a dialog or page that is a component of its own; a dialog whose component stays mounted has <Leaves /> inside it.
 */
export function useLeave(ref: RefObject<HTMLElement | null>, kind: "dialog" | "page" = "dialog") {
  useLayoutEffect(() => {
    const el = ref.current
    if (el && kind === "dialog" && moving()) morphIn(el)
    return () => { if (el) leave(el, kind) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
