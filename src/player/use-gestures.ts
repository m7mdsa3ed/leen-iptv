import { useEffect, useRef, useState, type RefObject } from "react"
import { classify, dragLevel, dragSeconds, type Gesture } from "./features-pure"
import { FITS, usePrefs } from "./prefs"
import type { P } from "./use-player"

const LONG_MS = 450 // a still finger this long = hold for 2x
const DOUBLE_MS = 300

/** What a drag shows while it lasts (the OSD in the middle): seek target / level. */
export type GestureHud = { kind: Exclude<Gesture, "none">; value: number } | null

/**
 * Touch on the video surface (phones / tablets, not TV, not a mouse). One finger:
 *   tap = controls on / off · double tap on a side third = -10 / +10 s (keeps adding while tapping) · long press = 2x while held ·
 *   drag sideways = seek preview (the video jumps on release) · drag up / down on the start half = brightness, end half = volume ·
 *   swipe up from the lower part = the panel
 * Two fingers: pinch out = Zoom, pinch in = Fit.
 * Locked (the lock button): every touch only shows the unlock button. Gestures can be turned off (Settings > Playback): then only
 * taps, double taps and the swipe up remain.
 */
export function useGestures(p: P, vref: RefObject<HTMLVideoElement | null>, enabled: boolean) {
  const { gestures } = usePrefs()
  const on = enabled && gestures
  const s = useRef<{ x: number; y: number; w: number; h: number; g: Gesture; from: number; at: number; long: boolean; pinch?: number } | null>(null)
  const longT = useRef(0), tapT = useRef(0), lastTap = useRef(0)
  const [hud, setHud] = useState<GestureHud>(null)
  const pr = useRef(p)
  pr.current = p
  useEffect(() => () => { clearTimeout(longT.current); clearTimeout(tapT.current) }, [])

  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

  const onTouchStart = (e: React.TouchEvent) => {
    const P = pr.current
    if ((e.target as HTMLElement).closest("[data-seek],[data-modal],button,input")) { s.current = null; return }
    if (P.locked || P.layer !== "none" || P.E.err) { s.current = null; return }
    if (e.touches.length === 2 && on) { if (s.current) s.current.pinch = dist(e.touches); clearTimeout(longT.current); return }
    const t = e.touches[0], b = (e.currentTarget as HTMLElement).getBoundingClientRect()
    s.current = { x: t.clientX, y: t.clientY, w: b.width, h: b.height, g: "none", from: 0, at: Date.now(), long: false }
    clearTimeout(longT.current)
    if (on && !P.live) longT.current = window.setTimeout(() => { if (s.current && s.current.g === "none") { s.current.long = true; pr.current.holdFast(true); pr.current.fire("fast", "2x") } }, LONG_MS)
  }

  const onTouchMove = (e: React.TouchEvent) => {
    const st = s.current, P = pr.current
    if (!st || !on) return
    if (e.touches.length === 2 && st.pinch) {
      const d = dist(e.touches)
      if (Math.abs(d - st.pinch) > 60) { P.setFit(d > st.pinch ? FITS.indexOf("cover") : FITS.indexOf("contain")); st.pinch = undefined; st.g = "none"; s.current = null }
      return
    }
    if (st.long) return
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y
    if (st.g === "none") {
      const g = classify({ x0: st.x, w: st.w, dx, dy, live: P.live })
      // a swipe up that starts in the lower third is the panel, not volume / brightness
      if (g === "none" || ((g === "volume" || g === "bright") && st.y > st.h * 0.66 && dy < 0)) return
      clearTimeout(longT.current)
      st.g = g
      st.from = g === "seek" ? vref.current?.currentTime ?? 0 : g === "volume" ? (P.muted ? 0 : P.vol) : P.bright
      if (g === "seek") P.hide()
    }
    if (st.g === "seek") {
      const v = vref.current
      const dur = v && isFinite(v.duration) ? v.duration : 0
      const to = Math.min(Math.max(0, st.from + dragSeconds(dx, st.w, dur)), Math.max(0, dur - 0.5))
      P.previewSeek(to); setHud({ kind: "seek", value: to - st.from })
    } else if (st.g === "volume") {
      const l = dragLevel(st.from, dy, st.h); P.setVolume(l, false); setHud({ kind: "volume", value: l })
    } else if (st.g === "bright") {
      const l = dragLevel(st.from, dy, st.h); P.setBright(l); setHud({ kind: "bright", value: l })
    }
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const st = s.current, P = pr.current
    clearTimeout(longT.current)
    s.current = null
    if (P.locked) { P.poke(); return }
    if (!st) return
    if (st.long) { P.holdFast(false); return }
    if (st.g === "seek") { P.commitSeek(); setHud(null); P.poke(); return }
    if (st.g !== "none") { setHud(null); return }
    const t = e.changedTouches[0], dx = t.clientX - st.x, dy = t.clientY - st.y
    // swipe up = the panel
    if (dy < -70 && Math.abs(dx) < Math.abs(dy) * 0.6) { P.openPanel(); return }
    if (Math.hypot(dx, dy) > 14 || Date.now() - st.at > LONG_MS) return
    // tap / double tap
    const now = Date.now(), x = t.clientX / st.w
    clearTimeout(tapT.current)
    const side = x < 1 / 3 ? -1 : x > 2 / 3 ? 1 : 0
    if (!P.live && side && now - lastTap.current < DOUBLE_MS) {
      lastTap.current = now // a run of taps keeps adding 10 s
      P.seek(side * 10)
      return
    }
    lastTap.current = now
    tapT.current = window.setTimeout(() => (pr.current.chrome ? pr.current.hide() : pr.current.poke()), P.live ? 0 : DOUBLE_MS)
  }

  const onTouchCancel = () => {
    const st = s.current, P = pr.current
    clearTimeout(longT.current); s.current = null
    if (st?.long) P.holdFast(false)
    if (st?.g === "seek") P.cancelSeek()
    setHud(null)
  }

  return { hud, handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel } }
}
