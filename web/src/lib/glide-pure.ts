/** The TV app's motion as pure functions (tv/crates/leen/src/motion.rs, `Track` and `Morph`): boxes that move on critically damped springs, sampled into keyframes.
 *  Tested by scripts/glide.check.ts. */
export type Rect = { x: number; y: number; w: number; h: number }

/** The edge that leads a move settles in LEAD ms, the edge that trails in TRAIL: a pill stretches toward where it is going, then catches up. */
export const LEAD = 200
export const TRAIL = 400
/** Card to poster, and back. */
export const FLIGHT = 320

/** A critically damped spring's way from 0 to 1, within 1% of it after `settle` ms. */
export function spring(ms: number, settle: number) {
  if (ms <= 0) return 0
  const x = (6.64 * ms) / settle
  return 1 - (1 + x) * Math.exp(-x)
}

export const same = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5

/** Where the pill is `ms` into its move from `a` to `b`. Moving right the right edge leads; left, the left one; the same for rows. */
export function between(a: Rect, b: Rect, ms: number): Rect {
  const axis = (p0: number, s0: number, p1: number, s1: number) => {
    const d = p1 + s1 / 2 - (p0 + s0 / 2)
    const first = spring(ms, d > 0.5 ? TRAIL : LEAD), last = spring(ms, d < -0.5 ? TRAIL : LEAD)
    const from = p0 + (p1 - p0) * first, to = p0 + s0 + (p1 + s1 - p0 - s0) * last
    return [from, Math.max(0, to - from)] as const
  }
  const [x, w] = axis(a.x, a.w, b.x, b.w), [y, h] = axis(a.y, a.h, b.y, b.h)
  return { x, y, w, h }
}

/** `r` drawn by an element of `b`'s size whose origin is the top left corner. */
export const asTransform = (r: Rect, b: Rect) => `translate(${r.x.toFixed(2)}px, ${r.y.toFixed(2)}px) scale(${(b.w ? r.w / b.w : 1).toFixed(4)}, ${(b.h ? r.h / b.h : 1).toFixed(4)})`

const STEPS = 16
/** The whole move as keyframes (TRAIL ms, linear between them): transforms only, so it runs off the main thread. */
export const frames = (a: Rect, b: Rect) =>
  Array.from({ length: STEPS + 1 }, (_, i) => ({ transform: asTransform(i === STEPS ? b : between(a, b, (TRAIL * i) / STEPS), b) }))

/** The corner a box really shows for its computed `border-radius`, in px: a pill's 9999px (or 50%) is half its short side, no more. */
export function corner(css: string, w: number, h: number) {
  const n = parseFloat(css) || 0
  return Math.min(css.trim().split(" ")[0].endsWith("%") ? (n / 100) * Math.min(w, h) : n, w / 2, h / 2)
}
