import { useLayoutEffect, useRef, type RefObject } from "react"
import { FLIGHT, asTransform, type Rect } from "@/lib/glide-pure"
import { mixRect, onScreen, rectOf, steps } from "@/lib/morph"
import { moving } from "@/lib/motion"

/**
 * The picture two pages share (tv/crates/leen/src/app.rs, `Hero`), in flight over everything:
 * - a card's grows into the title page's poster, and back to the card when that page closes; a wide card's turns into the poster on the way;
 * - a card's, an episode's or the title page's own grows until it fills the screen, when it is played.
 * The page's own poster stays out of sight until the flight lands.
 */
type Pic = { src: string; rect: Rect; whole: boolean } // whole = shown uncropped (a channel's logo)
type Taken = Pic & { id?: string; t: number }
let taken: Taken | null = null // what was pressed last
let flight: { el: HTMLElement; done: () => void } | null = null

/** The picture in `tile`, once it has loaded. */
function picIn(tile: HTMLElement | null | undefined, whole = false): Pic | null {
  const img = tile?.querySelector("img")
  if (!tile || !img?.complete || !img.naturalWidth) return null
  const rect = rectOf(tile)
  return onScreen(rect) ? { src: img.currentSrc || img.src, rect, whole } : null
}
const picOf = (card: HTMLElement) => picIn(card.querySelector<HTMLElement>("[data-tile]"), card.dataset.live !== undefined)

/** Remembers what a page or the player is opened from. Call once in App. */
export function installHero() {
  const f = (e: MouseEvent) => {
    taken = null
    if (!moving()) return
    const at = e.target as Element, card = at.closest?.<HTMLElement>("[data-card][data-id]"), ep = card ? null : at.closest?.<HTMLElement>(".sp-ep")
    // a button of the title page (Play): from the page's poster
    const p = card ? picOf(card) : ep ? picIn(ep.querySelector<HTMLElement>("[data-tile]") ?? ep) : picIn([...document.querySelectorAll<HTMLElement>("[data-hero]")].find((x) => x.getClientRects().length > 0))
    if (p) taken = { ...p, id: card?.dataset.id, t: performance.now() }
  }
  document.addEventListener("click", f, true)
  return () => document.removeEventListener("click", f, true)
}
const fresh = () => (taken && performance.now() - taken.t < 1200 ? taken : null)

/** `into` = the picture it turns into on the way. */
function fly(src: string, from: Rect, to: Rect, o: { into?: string; whole?: boolean; landed?: () => void; fade?: boolean } = {}) {
  const start = flight ? rectOf(flight.el) : from // turned round half way: on from where it is
  flight?.done()
  const el = document.createElement("div")
  el.className = o.whole ? "hero-fly hero-fly-whole" : "hero-fly"
  el.setAttribute("aria-hidden", "true")
  for (const s of o.into && o.into !== src ? [src, o.into] : [src]) {
    const img = document.createElement("img")
    img.src = s
    img.alt = ""
    el.append(img)
  }
  document.body.append(el)
  const same = Math.abs(start.w / start.h - to.w / to.h) < 0.06
  const box = (r: Rect) => ({ width: `${r.w.toFixed(1)}px`, height: `${r.h.toFixed(1)}px` })
  Object.assign(el.style, box(to), { transform: asTransform(to, to) })
  const path = steps(FLIGHT).map((p) => mixRect(start, to, p))
  // another shape: the box itself changes, so the picture is cropped as it goes and never squeezed
  const a = el.animate(same ? path.map((r) => ({ transform: asTransform(r, to) })) : path.map((r) => ({ transform: `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`, ...box(r) })), { duration: FLIGHT, fill: "forwards" })
  if (el.childElementCount > 1) el.lastElementChild!.animate({ opacity: [0, 1] }, { duration: FLIGHT * 0.7, fill: "backwards" })
  const me = { el, done: () => { if (flight === me) flight = null; el.remove(); o.landed?.() } }
  flight = me
  a.onfinish = () => {
    if (flight !== me) return
    if (!o.fade) return me.done()
    const out = el.animate({ opacity: [1, 0] }, { duration: 200, easing: "ease-out", fill: "forwards" })
    out.onfinish = () => { if (flight === me) me.done() }
  }
}

/** The player has just come up: what was pressed grows over it until it fills the screen, then clears. */
export function opensFull() {
  const p = moving() ? fresh() : null
  taken = null
  if (p) fly(p.src, p.rect, { x: 0, y: 0, w: innerWidth, h: innerHeight }, { whole: p.whole, fade: true })
}

/** On the title page's poster. `on` = the poster is on the page. `over`: it is the art behind the page (phones), which stays in sight under the flight. */
export function useHero(ref: RefObject<HTMLElement | null>, on: boolean, over = false) {
  const card = useRef<Taken | null>(null) // the card this page came from: kept while a page over it (the player) hides this one, which runs the effect again
  useLayoutEffect(() => {
    const el = ref.current
    if (!on || !el || !moving()) return
    el.dataset.hero = ""
    const now = card.current ? null : fresh()
    if (now?.id) {
      card.current = now
      taken = null // one card, one page: the page under this one must not take it for its own when it comes back
      el.dataset.flies = "" // left out of the page's leaving copy (index.css)
      // where it will be once the page has risen in, not where the entrance starts it
      const page = el.closest<HTMLElement>("[data-page-content]")
      if (page) page.style.animation = "none"
      const to = rectOf(el)
      if (page) page.style.animation = ""
      if (onScreen(to)) {
        if (!over) el.style.visibility = "hidden"
        fly(now.src, now.rect, to, { into: el.querySelector("img")?.src, fade: over, landed: () => { el.style.visibility = "" } })
      }
    }
    return () => {
      const at = rectOf(el), from = card.current, src = el.querySelector("img")?.currentSrc
      if (!from || !onScreen(at)) return
      requestAnimationFrame(() => {
        if (el.isConnected) return
        // the page under it is back: the same card, if it is still on screen
        const home = [...document.querySelectorAll<HTMLElement>("[data-card][data-id]")].find((c) => c.dataset.id === from.id && c.getClientRects().length > 0 && !c.closest(".leaving"))
        const p = home && picOf(home)
        if (p) fly(src || from.src, at, p.rect, { into: p.src })
      })
    }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
}
