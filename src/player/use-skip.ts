import { useEffect, useRef, useState, type RefObject } from "react"
import { activeMarker, markersFor, skipTarget, type Marker } from "./features-pure"
import type { AutoSkip } from "./prefs"

/** Kinds auto-skip may jump over, per setting. Credits are never auto-skipped: the Next card (or the end) handles them. */
const AUTO: Record<AutoSkip, Marker["kind"][]> = { off: [], intro: ["intro"], all: ["intro", "recap", "preview", "commercial"] }

/**
 * The Skip button's state: the marker the playhead is in (server markers, else the fixed intro guess on episodes), re-rendering
 * only when it changes, not on every timeupdate. Auto-skip jumps a server marker once (seeking back into it shows the button
 * instead). Credits with a next episode: Skip plays it.
 */
export function useSkip(o: { vref: RefObject<HTMLVideoElement | null>; itemId: string; server: Marker[]; episode: boolean; live: boolean; auto: AutoSkip; hasNext: boolean; onNext: () => void; onAuto: (m: Marker) => void }) {
  const { vref } = o
  const [m, setM] = useState<Marker | null>(null)
  const done = useRef(new Set<string>()) // markers auto-skipped on this item
  const cb = useRef(o)
  cb.current = o
  useEffect(() => { done.current.clear(); setM(null) }, [o.itemId])
  useEffect(() => {
    const v = vref.current
    if (!v || o.live) return setM(null)
    const f = () => {
      const c = cb.current
      const list = markersFor(c.server, { episode: c.episode, dur: isFinite(v.duration) ? v.duration : 0 })
      const a = activeMarker(list, v.currentTime)
      if (a && !a.guess && AUTO[c.auto].includes(a.kind)) {
        const key = `${a.kind}@${a.start}`
        if (!done.current.has(key)) { done.current.add(key); v.currentTime = a.end; c.onAuto(a); return }
      }
      setM((p) => (p === a || (p && a && p.kind === a.kind && p.start === a.start) ? p : a))
    }
    f()
    const ev = ["timeupdate", "seeked", "loadedmetadata"]
    ev.forEach((x) => v.addEventListener(x, f))
    return () => ev.forEach((x) => v.removeEventListener(x, f))
  }, [o.itemId, o.live, o.server]) // eslint-disable-line react-hooks/exhaustive-deps

  const next = !!m && m.kind === "credits" && o.hasNext
  const skip = () => {
    const v = vref.current
    if (!v || !m) return
    if (next) return o.onNext()
    v.currentTime = Math.min(skipTarget(m, v.currentTime), isFinite(v.duration) ? v.duration - 0.5 : 1e9)
  }
  return { marker: m, next, skip }
}
