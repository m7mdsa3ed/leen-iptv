import { useEffect, useState, type RefObject } from "react"
import { isTv } from "@/lib/device"
import { useNotify } from "@/lib/notify"
import { castStart, castStop } from "@/lib/cast"
import { logQuiet } from "@/lib/errlog"
import { useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { usePrefs } from "./prefs"
import { canLockOrient, fsEl, isPortrait, lockOrient, unlockOrient, type OrientLock } from "./util"

// the browser said no to an orientation lock once (NotSupportedError, or no page fullscreen): stop offering Rotate this session
let lockRefused = false

/**
 * The screen around the video: fullscreen, screen rotation (touch, fullscreen only), picture in picture, Cast and the wake lock.
 * Nothing in here knows about the queue or the controls.
 */
export function useScreen(o: { vref: RefObject<HTMLVideoElement | null>; item: Item; live: boolean; url: string; raw: string; paused: boolean; err: boolean }) {
  const { vref } = o
  const t = useT()

  /* ---------- fullscreen ---------- */
  const [fs, setFs] = useState(false)
  useEffect(() => {
    const f = () => setFs(!!fsEl())
    document.addEventListener("fullscreenchange", f); document.addEventListener("webkitfullscreenchange", f)
    return () => { document.removeEventListener("fullscreenchange", f); document.removeEventListener("webkitfullscreenchange", f) }
  }, [])
  const exitFs = () => { const d = document as unknown as Record<string, (() => Promise<void> | void) | undefined>; void Promise.resolve((d.exitFullscreen || d.webkitExitFullscreen)?.call(document)).catch(logQuiet("Exit fullscreen", "playback")) }
  // the page, not the player alone: what opens over the player (Ask Leen, a PIN, a menu) is outside it and would not be seen.
  // the request can reject silently: then the player, then the <video>'s own fullscreen (iOS; not for `auto`: a
  // native fullscreen nobody asked for takes over the controls)
  const enterFs = (rootEl?: HTMLElement | null, auto = false): Promise<boolean> => {
    type Fs = { requestFullscreen?: () => Promise<void> | void; webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void }
    const req = (el: Element | null | undefined) => { const e = el as unknown as Fs | null; const f = e?.requestFullscreen || e?.webkitRequestFullscreen; return f ? Promise.resolve(f.call(e)) : Promise.reject(new Error("unsupported")) }
    const p = req(document.documentElement).catch(() => req(rootEl))
    return (auto ? p : p.catch(() => (vref.current as unknown as Fs | null)?.webkitEnterFullscreen?.())).then(() => true, () => false)
  }
  const toggleFs = (rootEl?: HTMLElement | null) => { if (fsEl()) exitFs(); else void enterFs(rootEl) }
  useEffect(() => () => { unlockOrient(); if (fsEl() === document.documentElement) exitFs() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- screen orientation (touch devices, fullscreen only): `orient` = follow the video's shape, always landscape, or the
     device's own rotation; Rotate picks one for this session. Works with the system's auto-rotate off (Chromium/Android); where it is
     refused (iOS) the button goes away. ---------- */
  const { orient } = usePrefs()
  const [turn, setTurn] = useState<OrientLock | null>(null)
  const [wide, setWide] = useState<boolean | null>(null) // the video's shape, once known
  const [canTurn, setCanTurn] = useState(() => !isTv && !lockRefused && canLockOrient())
  useEffect(() => {
    const v = vref.current
    if (!v) return
    const f = () => setWide(v.videoWidth && v.videoHeight ? v.videoWidth >= v.videoHeight : null)
    v.addEventListener("loadedmetadata", f); v.addEventListener("resize", f)
    return () => { v.removeEventListener("loadedmetadata", f); v.removeEventListener("resize", f) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const want: OrientLock | null = turn ?? (orient === "landscape" ? "landscape" : orient === "video" && wide !== null ? (wide ? "landscape" : "portrait") : null)
  const refuse = (say: boolean) => {
    lockRefused = true; setCanTurn(false); setTurn(null)
    if (say) useNotify.getState().push({ title: t("player.rotate.unsupported") })
  }
  useEffect(() => {
    if (!canTurn || !fs) return
    if (!want) return unlockOrient()
    lockOrient(want).catch((e: unknown) => {
      if (e instanceof Error && e.name === "NotSupportedError") refuse(!!turn) // else e.g. AbortError: a newer lock replaced it
    })
  }, [fs, want, canTurn]) // eslint-disable-line react-hooks/exhaustive-deps
  const rotate = (rootEl?: HTMLElement | null) => {
    setTurn((want ?? (isPortrait() ? "portrait" : "landscape")) === "landscape" ? "portrait" : "landscape")
    if (!fsEl()) void enterFs(rootEl, true).then((ok) => { if (!ok) refuse(true) }) // the lock needs page fullscreen (iPhone has none)
  }

  /* ---------- picture in picture ---------- */
  const canPip = !isTv && typeof document !== "undefined" && !!document.pictureInPictureEnabled
  const [pip, setPip] = useState(false)
  const togglePip = () => { const v = vref.current; if (v) void (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(logQuiet("Picture in picture", "playback")) }
  useEffect(() => {
    const v = vref.current
    if (!v || !canPip) return
    const on = () => setPip(true), off = () => setPip(false)
    v.addEventListener("enterpictureinpicture", on); v.addEventListener("leavepictureinpicture", off)
    try { navigator.mediaSession.setActionHandler("enterpictureinpicture" as MediaSessionAction, togglePip) } catch { /* not supported */ }
    return () => {
      v.removeEventListener("enterpictureinpicture", on); v.removeEventListener("leavepictureinpicture", off)
      if (document.pictureInPictureElement === v) void document.exitPictureInPicture().catch(logQuiet("Picture in picture", "playback"))
      try { navigator.mediaSession.setActionHandler("enterpictureinpicture" as MediaSessionAction, null) } catch { /* ignore */ }
    }
  }, [canPip]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Cast ---------- */
  const [casting, setCasting] = useState(false)
  const cast = async () => {
    const toast = useNotify.getState().push
    if (casting) { castStop(); setCasting(false); return toast({ title: t("player.cast.stopped") }) } // ponytail: a session ended from the TV side is not noticed; the next press resets
    try {
      const dev = await castStart({ url: o.url, raw: o.raw, title: o.item.name, image: o.item.logo, live: o.live, at: vref.current?.currentTime ?? 0 })
      vref.current?.pause(); setCasting(true); toast({ title: t("player.cast.to", { name: dev }) })
    } catch (e) {
      const m = e instanceof Error ? e.message : ""
      if (m !== "cancel") toast({ title: t("player.cast.failed"), body: m === "unavailable" ? t("player.cast.unavailable") : m })
    }
  }

  /* ---------- the screen stays on while something plays (not TV: webOS keeps it on itself) ---------- */
  useEffect(() => {
    if (isTv || o.paused || o.err) return
    let l: WakeLockSentinel | null = null
    const get = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((x) => (l = x), logQuiet("Wake lock", "playback")) }
    get(); document.addEventListener("visibilitychange", get)
    return () => { document.removeEventListener("visibilitychange", get); void l?.release() }
  }, [o.paused, o.err])

  return { fs, toggleFs, enterFs, canTurn, rotate, canPip, pip, togglePip, casting, cast }
}
