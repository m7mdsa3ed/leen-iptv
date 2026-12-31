import { useEffect, useRef } from "react"
import { isTv, useTouch } from "@/lib/device"
import { navState } from "@/lib/nav"
import type { Session } from "./resume-source"
import { useAsk } from "@/voice/store"
import { useApp } from "@/lib/store"
import { ErrorView, NextCard } from "./cards"
import { Chrome, VideoClock } from "./chrome"
import { Flash, NumberEntry } from "./indicators"
import { Loading } from "./loading"
import { Channels } from "./live"
import { GestureOsd, HelpSheet, LockOverlay, SkipButton } from "./overlays"
import { playerApi } from "./host"
import { Panel } from "./panel"
import { FITS, prefs } from "./prefs"
import { Streams } from "./streams"
import { Subtitles } from "./subtitles"
import { useGestures } from "./use-gestures"
import { useKeys } from "./use-keys"
import { usePlayer } from "./use-player"
import { fsEl } from "./util"
import "./player.css"

/**
 * The player screen. Everything it does lives in usePlayer (use-player.ts); keys in use-keys.ts; the look in player.css + ui.tsx.
 * On screen, at most one of: clean video · the chrome (top bar + the dock: what is playing, scrubber, control row; chrome.tsx) ·
 * the panel (Episodes / Audio & subtitles / Playback / Info) · the live channel list · the shortcuts · the error. Plus what floats:
 * the dock's head alone after a change of item, Skip intro / credits and the Next episode card (above the dock), the flash, the
 * gesture level, the spinner, and the touch lock. Keys: use-keys.ts; touch: use-gestures.ts; mouse: here.
 * `start` = from the beginning.
 */
export default function Player({ queue, index, start, stream }: Session) {
  const vref = useRef<HTMLVideoElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const touch = useTouch() && !isTv
  const p = usePlayer({ queue, index, start, stream, vref })
  const getRoot = () => root.current
  playerApi.cur = p
  useEffect(() => () => { playerApi.cur = null }, [])
  const asking = useAsk((s) => s.open)
  const size = useApp((s) => s.settings.playerSize ?? "normal"), bar = useApp((s) => s.settings.playerBar ?? "red") // Player studio
  useEffect(() => { p.duck(asking) }, [asking, p.E.started]) // eslint-disable-line react-hooks/exhaustive-deps -- started: a title that begins under it too
  // the dock: what is playing (paused: the title's metadata, paused.tsx), + the controls while they are up
  const dock = p.stopped || (p.layer === "none" && !p.E.err && (p.chrome || p.banner))
  useKeys({ ...p, root: getRoot })
  const G = useGestures(p, vref, touch)

  /* the app's D-pad nav stays out while nothing focusable is on screen (the keys are the player's then) */
  navState.lock = !p.chrome && p.layer === "none" && !p.E.err && !p.nextOn && !p.skip
  useEffect(() => () => { navState.lock = false }, [])

  /* TV focus: the controls come up on the scrubber (live: the first chip), or back on the chip whose layer just closed; the error on Retry */
  const back = useRef("")
  useEffect(() => { if (p.layer === "panel") back.current = p.tab; else if (p.layer === "channels") back.current = "channels" }, [p.layer]) // eslint-disable-line react-hooks/exhaustive-deps
  const skipOn = !!p.skip
  useEffect(() => {
    if (!isTv || !p.chrome || p.layer !== "none" || p.E.err || p.nextOn) return
    const id = requestAnimationFrame(() => {
      const r = root.current
      const a = document.activeElement as HTMLElement | null
      if (!r || (a && r.contains(a) && a.closest("[data-controls],[data-skip]"))) return // already on a control (or on Skip)
      const el = (back.current && r.querySelector<HTMLElement>(`[data-tabchip="${back.current}"]`)) || r.querySelector<HTMLElement>("[data-seek]") || r.querySelector<HTMLElement>("[data-tabchip]")
      back.current = ""
      el?.focus()
    })
    return () => cancelAnimationFrame(id)
  }, [p.chrome, p.layer, p.E.err, p.nextOn, skipOn])
  useEffect(() => { if (p.E.err) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[role=alertdialog] [data-autofocus]")?.focus()) }, [p.E.err])

  /* touch devices: fullscreen as playback starts (the tap that opened the player still counts as a user gesture). Refused (opened
     by a reload or a link): asked once more on the first touch. Leaving fullscreen after that is the viewer's choice. */
  const fsRetry = useRef(false)
  useEffect(() => {
    if (touch && prefs().fsOnPlay && !fsEl()) void p.enterFs(root.current, true).then((ok) => { fsRetry.current = !ok })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const retryFs = () => { if (fsRetry.current) { fsRetry.current = false; if (!fsEl()) void p.enterFs(root.current, true) } }

  /* mouse: click = play / pause, double click = fullscreen, wheel = volume (live: zap). Touch is use-gestures. */
  const ptr = useRef("mouse")
  const wheelAt = useRef(0)
  const onVideoClick = () => { if (!isTv && ptr.current === "mouse") { p.toggle(); p.poke() } }
  const onWheel = (e: React.WheelEvent) => {
    if (isTv || touch || p.layer !== "none" || !e.deltaY || (e.target as HTMLElement).closest("[data-modal]")) return
    const now = Date.now()
    if (now - wheelAt.current < (p.live ? 400 : 40)) return
    wheelAt.current = now
    const d = e.deltaY < 0 ? 1 : -1
    if (p.live) p.zap(d); else p.setVolume((p.muted ? 0 : p.vol) + d * 0.05)
    p.poke()
  }

  return (
    <div
      ref={root}
      data-dock={dock ? "" : undefined}
      data-btn={size}
      data-bar={bar}
      className={`dark pl-root fixed inset-0 overflow-hidden bg-black text-white${!p.chrome && p.layer === "none" && !isTv ? " cursor-none" : ""}`}
      onMouseMove={() => { if (ptr.current === "mouse") p.poke() }}
      onWheel={onWheel}
      onTouchStart={G.handlers.onTouchStart}
      onTouchMove={G.handlers.onTouchMove}
      onTouchEnd={(e) => { retryFs(); G.handlers.onTouchEnd(e) }}
      onTouchCancel={G.handlers.onTouchCancel}
    >
      <video
        ref={vref}
        playsInline
        className="size-full"
        style={{ objectFit: FITS[p.fit], filter: p.bright !== 0.6 ? `brightness(${(0.25 + p.bright * 1.25).toFixed(2)})` : undefined }}
        onPointerDown={(e) => (ptr.current = e.pointerType)}
        onClick={onVideoClick}
        onDoubleClick={() => !isTv && ptr.current === "mouse" && p.toggleFs(root.current)}
        {...p.video}
      />
      <Subtitles vref={vref} lift={dock && !p.stopped} />{/* paused: the panel covers them */}
      <Loading p={p} />
      <Flash f={p.flash} />
      <GestureOsd hud={G.hud} />
      {p.num && <NumberEntry n={p.num} />}
      {p.clock && p.layer === "none" && !p.E.err && <VideoClock />}
      {!p.locked && <Chrome p={p} vref={vref} tv={isTv} touch={touch} dock={dock} root={getRoot} />}
      {p.layer === "none" && !p.E.err && !p.locked && (p.skip || (p.nextOn && p.nextItem)) && (
        <div className="pl-float">
          {p.skip && <SkipButton p={p} tv={isTv} />}
          {p.nextOn && p.nextItem && <NextCard item={p.nextItem} secs={p.nu.secs} auto={p.autoNext} tv={isTv} onPlay={p.nu.skip} onCancel={p.nu.cancel} />}
        </div>
      )}
      <LockOverlay p={p} />
      {p.layer === "panel" && <Panel p={p} />}
      {p.layer === "help" && <HelpSheet p={p} />}
      {p.layer === "streams" && <Streams p={p} />}
      {p.layer === "channels" && <Channels item={p.item} onTune={(c, list) => { p.closeLayer(); p.playItem(c, list) }} onClose={p.closeLayer} />}
      {p.E.err && <ErrorView name={p.item.name} msg={p.E.err} canNext={p.queue.length > 1} onRetry={p.E.retry} onNext={() => p.zap(1)} onBack={p.leave} />}
    </div>
  )
}
