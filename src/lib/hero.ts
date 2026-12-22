import { useLayoutEffect, useRef, type RefObject } from "react"
import { FLIGHT, asTransform, spring, type Rect } from "@/lib/glide-pure"
import { moving } from "@/lib/motion"

/**
 * The shared element between a poster card and the title page (tv/crates/leen/src/app.rs, `Hero`): the card's poster grows into the page's, and flies back to the
 * card when the page closes. One picture over everything; the page's own poster stays out of sight until it lands.
 */
type Taken = { id: string; src: string; from: Rect; t: number }
let taken: Taken | null = null // the poster card opened last
let flight: { el: HTMLElement; done: () => void } | null = null

const rectOf = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
const onScreen = (r: Rect) => r.w > 0 && r.x + r.w > 0 && r.x < innerWidth && r.y + r.h > 0 && r.y < innerHeight

/** The poster of a card: its tile and its picture, when that has loaded. */
function posterOf(card: Element) {
  const tile = card.querySelector<HTMLElement>("[data-tile]"), img = tile?.querySelector("img")
  if (!tile || !img?.complete || !img.naturalWidth) return null
  const r = rectOf(tile)
  return r.h > r.w && onScreen(r) ? { src: img.currentSrc || img.src, rect: r } : null
}

/** Remembers which card a title was opened from. Call once in App. */
export function installHero() {
  const f = (e: MouseEvent) => {
    const card = (e.target as Element).closest?.<HTMLElement>("[data-card][data-id]")
    const p = card && moving() ? posterOf(card) : null
    taken = p && card ? { id: card.dataset.id!, src: p.src, from: p.rect, t: performance.now() } : null
  }
  document.addEventListener("click", f, true)
  return () => document.removeEventListener("click", f, true)
}

function fly(src: string, from: Rect, to: Rect, landed?: () => void) {
  const start = flight ? rectOf(flight.el) : from // turned round half way: on from where it is
  flight?.done()
  const el = document.createElement("div")
  el.className = "hero-fly"
  el.setAttribute("aria-hidden", "true")
  el.style.width = `${to.w}px`
  el.style.height = `${to.h}px`
  el.style.transform = asTransform(to, to)
  const img = document.createElement("img")
  img.src = src
  img.alt = ""
  el.append(img)
  document.body.append(el)
  const n = 14
  const keys = Array.from({ length: n + 1 }, (_, i) => {
    const p = i === n ? 1 : spring((FLIGHT * i) / n, FLIGHT), mix = (a: number, b: number) => a + (b - a) * p
    return { transform: asTransform({ x: mix(start.x, to.x), y: mix(start.y, to.y), w: mix(start.w, to.w), h: mix(start.h, to.h) }, to) }
  })
  const me = { el, done: () => { if (flight === me) flight = null; el.remove(); landed?.() } }
  flight = me
  const a = el.animate(keys, { duration: FLIGHT })
  a.onfinish = () => { if (flight === me) me.done() }
}

/** On the title page's poster. `on` = the poster is on the page. */
export function useHero(ref: RefObject<HTMLElement | null>, on: boolean) {
  const card = useRef<Taken | null>(null) // the card this page came from: kept while a page over it (the player) hides this one, which runs the effect again
  useLayoutEffect(() => {
    const el = ref.current
    if (!on || !el || !moving()) return
    const fresh = !card.current && taken && performance.now() - taken.t < 1200 ? taken : null
    if (fresh) {
      card.current = fresh
      taken = null // one card, one page: the page under this one must not take it for its own when it comes back
      el.dataset.flies = "" // left out of the page's leaving copy (index.css)
      // where it will be once the page has risen in, not where the entrance starts it
      const page = el.closest<HTMLElement>("[data-page-content]")
      if (page) page.style.animation = "none"
      const to = rectOf(el)
      if (page) page.style.animation = ""
      if (onScreen(to)) {
        el.style.visibility = "hidden"
        fly(fresh.src, fresh.from, to, () => { el.style.visibility = "" })
      }
    }
    return () => {
      const at = rectOf(el), from = card.current
      if (!from || !onScreen(at)) return
      requestAnimationFrame(() => {
        if (el.isConnected) return
        // the page under it is back: the same card, if it is still on screen
        const home = [...document.querySelectorAll<HTMLElement>("[data-card][data-id]")].find((c) => c.dataset.id === from.id && c.getClientRects().length > 0 && !c.closest(".leaving"))
        const p = home && posterOf(home)
        if (p) fly(from.src, at, p.rect)
      })
    }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
}
