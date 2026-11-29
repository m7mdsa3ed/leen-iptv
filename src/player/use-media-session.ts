import { useEffect, useRef, type RefObject } from "react"
import type { Item } from "@/lib/types"

type Act = { play: () => void; pause: () => void; seek: (d: number) => void; seekTo: (s: number) => void; next?: () => void; prev?: () => void }
const ACTIONS: MediaSessionAction[] = ["play", "pause", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"]

/**
 * Media Session: the title and artwork on the lock screen / notification shade / keyboard media keys / headset buttons, with
 * play, pause, seek and previous / next (episode or channel). The position state keeps the system scrubber in step (VOD only).
 */
export function useMediaSession(o: { vref: RefObject<HTMLVideoElement | null>; item: Item; title: string; sub: string; live: boolean } & Act) {
  const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined
  const act = useRef<Act>(o)
  act.current = o

  useEffect(() => {
    if (!ms || typeof MediaMetadata === "undefined") return
    const art = o.item.backdrop || o.item.logo
    ms.metadata = new MediaMetadata({ title: o.title, artist: o.sub, album: "Leen TV", artwork: art ? [{ src: art, sizes: "512x512" }] : [] })
    return () => { ms.metadata = null }
  }, [o.item.id, o.title, o.sub]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ms) return
    const set = (a: MediaSessionAction, f: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, f) } catch { /* not supported here */ } }
    set("play", () => act.current.play())
    set("pause", () => act.current.pause())
    set("seekbackward", o.live ? null : (d) => act.current.seek(-(d.seekOffset || 10)))
    set("seekforward", o.live ? null : (d) => act.current.seek(d.seekOffset || 10))
    set("seekto", o.live ? null : (d) => { if (d.seekTime !== undefined) act.current.seekTo(d.seekTime) })
    set("previoustrack", o.prev ? () => act.current.prev?.() : null)
    set("nexttrack", o.next ? () => act.current.next?.() : null)
    return () => ACTIONS.forEach((a) => set(a, null))
  }, [o.live, !!o.prev, !!o.next]) // eslint-disable-line react-hooks/exhaustive-deps

  /* the system scrubber: duration, position, rate (every few seconds and on seeks) */
  useEffect(() => {
    const v = o.vref.current
    if (!ms?.setPositionState || !v || o.live) return
    let last = 0
    const f = (e?: Event) => {
      const now = Date.now()
      if (e?.type === "timeupdate" && now - last < 5000) return
      last = now
      if (!(v.duration > 0) || !isFinite(v.duration)) return
      try { ms.setPositionState({ duration: v.duration, position: Math.min(v.currentTime, v.duration), playbackRate: v.playbackRate || 1 }) } catch { /* a position past the duration mid-switch */ }
    }
    const ev = ["timeupdate", "seeked", "ratechange", "durationchange"]
    ev.forEach((x) => v.addEventListener(x, f))
    return () => ev.forEach((x) => v.removeEventListener(x, f))
  }, [o.item.id, o.live]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = o.vref.current
    if (!ms || !v) return
    const f = () => { ms.playbackState = v.paused ? "paused" : "playing" }
    v.addEventListener("play", f); v.addEventListener("pause", f)
    return () => { v.removeEventListener("play", f); v.removeEventListener("pause", f) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
