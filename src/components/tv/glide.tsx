import { useLayoutEffect, useRef } from "react"
import { isTv } from "@/lib/device"
import { between, frames, same, TRAIL, type Rect } from "@/lib/glide-pure"
import { moving } from "@/lib/motion"

type Mark = "under" | "over" | "side"
const CURRENT = "[aria-current=page],[aria-current=true],[aria-pressed=true],[aria-selected=true]"
/** Where a named row's current pill was last: each tab page has a bar of its own, and the pill goes on from the bar before it. */
const lasts = new Map<string, Rect>()

/** One pill: where it goes, when it set off, and from where. */
class Track {
  aim: Rect | null = null
  item: Element | null = null
  private from: Rect | null = null
  private t0 = 0
  private anim?: Animation
  private el: HTMLElement
  constructor(el: HTMLElement) { this.el = el }

  private now(): Rect | null {
    if (!this.aim) return null
    return this.from ? between(this.from, this.aim, performance.now() - this.t0) : this.aim
  }

  /** Onto `r` (null = away). It slides from one item to another; the same item moving under it, or one after none, just has it. */
  to(item: Element | null, r: Rect | null, start?: Rect) {
    if (!r || !item) {
      this.el.style.opacity = "0"
      this.item = null
      this.aim = null
      return
    }
    if (this.item === item && this.aim && same(this.aim, r)) return
    const at = start ?? (this.item && this.item !== item ? this.now() : null)
    this.anim?.cancel()
    this.from = null
    this.item = item
    this.aim = r
    const s = this.el.style
    s.width = `${r.w}px`
    s.height = `${r.h}px`
    s.transform = `translate(${r.x}px, ${r.y}px)`
    s.opacity = "1"
    if (at && moving() && !same(at, r)) {
      this.from = at
      this.t0 = performance.now()
      this.anim = this.el.animate(frames(at, r), { duration: TRAIL })
    }
  }
}

/**
 * The pills of a row, strip or list of [data-pill] items, after the TV app's `Glide` (tv/crates/leen/src/motion.rs): one that marks the current item and one that
 * follows the remote, or the mouse. They slide and stretch from item to item instead of jumping. Render it as the first child of the items' container; it draws the
 * fills, so the items' own are cleared (index.css "[data-glide]"). Colours: --glide-cur, --glide-on; corners: --glide-r.
 * `mark` = a short accent bar on the current item: under it, over it, or at its start. `fill` off = the bar alone. `name` = the same row on another page.
 */
export function Glide({ mark, fill = true, follow = true, name }: { mark?: Mark; fill?: boolean; follow?: boolean; name?: string }) {
  const cur = useRef<HTMLSpanElement>(null), on = useRef<HTMLSpanElement>(null), bar = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const box = cur.current?.parentElement
    if (!box) return
    box.setAttribute("data-glide", "")
    const C = new Track(cur.current!), O = new Track(on.current!), M = new Track(bar.current!)
    let hover: Element | null = null, seen = false
    const rectOf = (el: Element): Rect => {
      const a = el.getBoundingClientRect(), b = box.getBoundingClientRect()
      return { x: a.left - b.left - box.clientLeft + box.scrollLeft, y: a.top - b.top - box.clientTop + box.scrollTop, w: a.width, h: a.height }
    }
    const markOf = (el: Element, r: Rect): Rect => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      if (mark === "side") return { x: document.documentElement.dir === "rtl" ? r.x + r.w - 0.2 * rem : r.x, y: r.y + r.h * 0.28, w: 0.2 * rem, h: r.h * 0.44 }
      const cs = getComputedStyle(el), pad = mark === "over" ? r.w * 0.3 : Math.min(parseFloat(cs.paddingLeft) || 0, r.w / 3)
      const off = parseFloat(cs.getPropertyValue("--glide-off")) || 0
      return { x: r.x + pad, y: mark === "over" ? r.y : r.y + r.h - 0.2 * rem + off * rem, w: r.w - 2 * pad, h: 0.2 * rem }
    }
    const current = () => {
      if (!box.clientWidth) return
      const el = box.querySelector(CURRENT), r = el && rectOf(el)
      const before = name && !seen ? lasts.get(name) : undefined // the first look on this page: on from the page before
      seen = true
      if (fill) C.to(el, r, before)
      if (mark) M.to(el, el && r && markOf(el, r), before && el ? markOf(el, before) : undefined)
      if (name && r) lasts.set(name, r)
    }
    const focus = () => {
      if (!follow || !box.clientWidth) return
      const f = document.activeElement?.closest("[data-pill]")
      const el = isTv ? (f && box.contains(f) ? f : null) : hover
      O.to(el, el && rectOf(el))
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      const el = (e.target as Element).closest("[data-pill]")
      if (el && box.contains(el) && !(el as HTMLButtonElement).disabled) { hover = el; focus() }
    }
    const out = () => { hover = null; focus() }
    const all = () => { current(); if (hover && !hover.isConnected) hover = null; focus() }
    all()
    const mo = new MutationObserver(all)
    mo.observe(box, { subtree: true, childList: true, attributeFilter: ["aria-current", "aria-pressed", "aria-selected"] })
    const ro = new ResizeObserver(() => {
      if (box.clientWidth) return all()
      seen = false // hidden: another page is up
      hover = null
      for (const t of [C, O, M]) t.to(null, null)
    })
    ro.observe(box)
    document.fonts?.ready.then(all).catch(() => {})
    if (isTv) { box.addEventListener("focusin", focus); box.addEventListener("focusout", focus) }
    else { box.addEventListener("pointerover", over); box.addEventListener("pointerleave", out) }
    return () => {
      mo.disconnect(); ro.disconnect()
      box.removeEventListener("focusin", focus); box.removeEventListener("focusout", focus)
      box.removeEventListener("pointerover", over); box.removeEventListener("pointerleave", out)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <><span ref={cur} aria-hidden data-pill-cur="" /><span ref={on} aria-hidden data-pill-on="" /><span ref={bar} aria-hidden data-pill-mark="" /></>
}
