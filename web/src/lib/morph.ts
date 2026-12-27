import { corner, FLIGHT, spring, type Rect } from "@/lib/glide-pure"

/**
 * What opens grows out of what was pressed, and goes back into it (the TV app's `Morph`, tv/crates/leen/src/motion.rs). Used by every dialog and menu through
 * lib/motion.ts useLeave, and for the parts two views have in common ([data-share], the Settings tiles and their pages).
 * Never by the opacity of a panel's parent: a glass panel blurs only what is under it up to the nearest ancestor that fades, so it would go clear.
 */
export const rectOf = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
export const onScreen = (r: Rect) => r.w > 0 && r.h > 0 && r.x + r.w > 0 && r.x < innerWidth && r.y + r.h > 0 && r.y < innerHeight
export const mixRect = (a: Rect, b: Rect, p: number): Rect => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p })

const STEPS = 14
/** Where a spring is at each of a move's keyframes, 0 to 1. */
export const steps = (ms: number) => Array.from({ length: STEPS + 1 }, (_, i) => (i === STEPS ? 1 : spring((ms * i) / STEPS, ms)))

const radius = (el: Element) => { const { w, h } = rectOf(el); return corner(getComputedStyle(el).borderTopLeftRadius, w, h) }

type From = { el: Element; rect: Rect; r: number }
let press: (From & { t: number }) | null = null

/** What was pressed last, for what opens from it. */
export function pressed(el: Element) {
  const rect = rectOf(el)
  press = { el, rect, r: radius(el.querySelector("[data-tile]") ?? el), t: performance.now() }
}
/** Call once in App. */
export function installPress() {
  const f = (e: Event) => { const el = (e.target as Element).closest?.("[data-card], [data-hold], button, a, [role=button], [data-nav]"); if (el) pressed(el) }
  document.addEventListener("click", f, true)
  document.addEventListener("contextmenu", f, true)
  return () => { document.removeEventListener("click", f, true); document.removeEventListener("contextmenu", f, true) }
}

const PANEL = "[data-dialog], .sp-glass, [data-palette-field], [data-status-panel] > div, .m-pop, .m-rise"
/** The part of a dialog that floats: the dialog itself for a menu and the player's sheets, else the panel on its dimmed ground. That is nearly always a child of
    the ground, so those are looked at first: what a panel holds may rise and pop too. */
const panelOf = (root: HTMLElement) =>
  root.matches("[role=menu], .pl-sheet") ? root : ([...root.children].find((c) => c.matches(PANEL)) as HTMLElement | undefined) ?? root.querySelector<HTMLElement>(PANEL)
const cameFrom = new WeakMap<Element, From>()
const entered = new WeakSet<Element>()

/** `el`, drawn at `at` instead of where it is (`home`), with its corners kept round whatever the stretch. */
const drawnAt = (at: Rect, home: Rect, r: number) => {
  const sx = at.w / home.w, sy = at.h / home.h
  return { transformOrigin: "0 0", transform: `translate(${(at.x - home.x).toFixed(2)}px, ${(at.y - home.y).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, borderRadius: `${(r / sx).toFixed(1)}px / ${(r / sy).toFixed(1)}px` }
}
/** A bottom sheet keeps its square feet, and everything else its round corners. */
const cornered = (el: Element, f: ReturnType<typeof drawnAt>) => (parseFloat(getComputedStyle(el).borderBottomLeftRadius) > 0 ? f : { transformOrigin: f.transformOrigin, transform: f.transform })

/** A dialog that has just been put on the page comes in. Call it before the first paint. */
export function morphIn(root: HTMLElement) {
  if (entered.has(root)) return // React's strict mode runs effects twice
  entered.add(root)
  const by = press && performance.now() - press.t < 1000 ? press : null
  // after the layout effects of this commit: a menu beside a card is placed in one
  queueMicrotask(() => {
    const panel = root.isConnected ? panelOf(root) : null
    if (!panel || !root.getClientRects().length) return
    const alone = panel === root || root.matches("[data-palette]") // the palette's ground is glass itself: it may fade as a whole
    if (!alone) {
      root.style.animation = "none"
      root.animate({ backgroundColor: ["transparent", getComputedStyle(root).backgroundColor] }, { duration: FLIGHT, easing: "ease-out" })
    }
    panel.style.animation = "none"
    const to = rectOf(panel)
    if (!to.w || !to.h) return
    const from = by && onScreen(by.rect) && !panel.contains(by.el) && by.rect.w * by.rect.h < innerWidth * innerHeight * 0.4 ? by : null
    if (!from) {
      const low = panel.classList.contains("m-rise")
      panel.animate([{ opacity: 0, transform: low ? "translate3d(0, 14px, 0)" : "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: FLIGHT, easing: "cubic-bezier(.2, 0, 0, 1)" })
      return
    }
    cameFrom.set(panel, from)
    const r = radius(panel)
    panel.animate(steps(FLIGHT).map((p) => cornered(panel, drawnAt(mixRect(from.rect, to, p), to, from.r + (r - from.r) * p))), { duration: FLIGHT })
    // what is in it shows once it has nearly its shape; no last keyframe: each ends at its own opacity
    for (const c of panel.children) c.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.3 }], { duration: FLIGHT * 1.2 })
  })
}

/** The dead copy of a closing dialog goes back to where it came from. `real` = the dialog it is a copy of. Returns what to call once the copy is on the page. */
export function morphOut(real: HTMLElement, copy: HTMLElement, ms: number): (() => void) | null {
  const was = panelOf(real), panel = panelOf(copy)
  if (!was || !panel || real.matches("[data-palette]")) return null
  const from = cameFrom.get(was)
  return () => {
    const end = { duration: ms, easing: "cubic-bezier(.2, 0, 0, 1)", fill: "forwards" } as const
    copy.classList.add("leaving-parts")
    if (panel !== copy) {
      copy.animate({ backgroundColor: [getComputedStyle(copy).backgroundColor, "transparent"] }, end)
      for (const c of copy.children) if (!c.contains(panel)) c.animate([{ opacity: 0, offset: 1 }], end)
    }
    const home = rectOf(panel), back = from?.el.isConnected ? rectOf(from.el) : null
    if (from && back && onScreen(back) && home.w && home.h) {
      const r = radius(panel)
      panel.animate([0, 0.6, 1].map((o) => ({ offset: o, opacity: o < 1 ? 1 : 0, ...cornered(panel, drawnAt(mixRect(home, back, o), home, r + (from.r - r) * o)) })), end)
      for (const c of panel.children) c.animate([{ opacity: 0, offset: 0.4 }, { opacity: 0, offset: 1 }], end)
    } else {
      panel.animate({ opacity: [1, 0], transform: ["none", panel.classList.contains("m-rise") ? "translate3d(0, 14px, 0)" : "scale(.94)"] }, end)
    }
  }
}

/** The parts of the view that is about to go which the next one has too, by name ([data-share="name"]; data-share-text = words, matched by their size). */
type Shared = { rect: Rect; size: number }
let marks = new Map<string, Shared>()
const shared = (el: HTMLElement): Shared => { const rect = rectOf(el); return { rect, size: el.dataset.shareText === undefined ? rect.h : parseFloat(getComputedStyle(el).fontSize) } }

export function takeShared(root: HTMLElement | null) {
  marks = new Map()
  root?.querySelectorAll<HTMLElement>("[data-share]").forEach((el) => { const s = shared(el); if (onScreen(s.rect)) marks.set(el.dataset.share!, s) })
}
/** Moves each of them from where it was. Returns how many there were. */
export function playShared(root: HTMLElement | null) {
  const rtl = document.documentElement.dir === "rtl"
  let n = 0
  root?.querySelectorAll<HTMLElement>("[data-share]").forEach((el) => {
    const a = marks.get(el.dataset.share!)
    if (!a) return
    const b = shared(el)
    if (!onScreen(b.rect) || !b.size) return
    const edge = (r: Rect) => (rtl ? r.x + r.w : r.x), dx = edge(a.rect) - edge(b.rect), dy = a.rect.y + a.rect.h / 2 - b.rect.y - b.rect.h / 2, k = a.size / b.size
    el.animate(steps(FLIGHT).map((p) => ({ transformOrigin: rtl ? "100% 50%" : "0 50%", transform: `translate(${(dx * (1 - p)).toFixed(2)}px, ${(dy * (1 - p)).toFixed(2)}px) scale(${(k + (1 - k) * p).toFixed(4)})` })), { duration: FLIGHT })
    n++
  })
  marks = new Map()
  return n
}
