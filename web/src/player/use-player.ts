import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { useRoute } from "@/lib/nav"
import { useApp } from "@/lib/store"
import { srcOfId } from "@/lib/merge-pure"
import { useMulti } from "@/lib/multi"
import { useCatalog } from "@/lib/catalog"
import { STREAM_QS, type StreamQ } from "@/lib/quality"
import { plexStopTranscode } from "@/lib/plex"
import { jellyfinStopTranscode } from "@/lib/jellyfin"
import { fmt, useT } from "@/lib/i18n"
import { askPin } from "@/components/tv/ui"
import type { NewEpisodesEvent } from "@/lib/new-episodes"
import type { Item } from "@/lib/types"
import { closePlayer, usePlayerHost } from "./host"
import { FITS, prefs, setPrefs, usePrefs } from "./prefs"
import { useFlash } from "./indicators"
import { playRefused } from "./engine"
import { creditsAt, nextSeek, SEEK_COMMIT_MS, shiftMinutes, shiftStamp } from "./features-pure"
import { usePlayback } from "./use-playback"
import { useNextUp } from "./use-next-up"
import { useSidecar } from "./use-sidecar"
import { useSource, type Picked, type Shift } from "./use-source"
import { useTracking } from "./use-tracking"
import { useTracks } from "./use-tracks"
import { useExtras } from "./use-extras"
import { useSkip } from "./use-skip"
import { useScreen } from "./use-screen"
import { useMediaSession } from "./use-media-session"
import { useProgramme } from "./programme"
import { useView, type Tab } from "./use-view"
import type { PlayerPart } from "./studio"
import { describe, isEpisode, mmss } from "./util"

export type { Layer, Tab } from "./use-view"

// ponytail: module-level so the picked quality carries to the next episode; resets to Original on reload
let lastQ: StreamQ = STREAM_QS[0]
/** Sleep timer value for "at the end of this title". */
export const SLEEP_END = -1

/** PIN-aware: run fn now, or after the profile PIN when the item's category is locked. */
export function useGuard() {
  const p = useApp((s) => s.profiles.find((x) => x.id === s.profileId))
  return (i: Item, fn: () => void) => {
    if (p?.pin && p.locked.includes(`${i.kind}|${i.group}`)) void askPin(p.pin).then((ok) => ok && fn())
    else fn()
  }
}

/**
 * The player's controller: the queue (episodes / the channels of a category), playback, tracks, preferences and the session.
 * What is on screen lives in useView, the screen around the video in useScreen, server extras (skip markers, thumbnails) in
 * useExtras + useSkip. The screen (player.tsx) only renders this; keys (use-keys.ts) and touch (use-gestures.ts) only call it.
 */
export function usePlayer(o: { queue: Item[]; index: number; start?: boolean; stream?: "keep" | "list"; vref: RefObject<HTMLVideoElement | null> }) {
  const { vref } = o
  const t = useT()
  const back = useRoute((s) => s.back)
  const guard = useGuard()

  /* ---------- queue ---------- */
  const [queue, setQueue] = useState(o.queue)
  const [idx, setIdx] = useState(o.index)
  const item = queue[idx]
  const qref = useRef(queue), idxRef = useRef(idx)
  qref.current = queue; idxRef.current = idx

  /* ---------- playback ---------- */
  const [q, setQ] = useState<StreamQ>(lastQ)
  const [pick, setPick] = useState<Picked & { id: string }>({ id: "" }) // media-server track picks, tagged with their item
  const picked: Picked = pick.id === item.id ? pick : {}
  const [shift, setShift] = useState<Shift | null>(null) // live catch-up of the playing channel
  const opened = useRef(o.queue[o.index]?.id) // the title Play was pressed on: the one whose streams are offered
  const S = useSource(item, q, picked, shift, item.id === opened.current && item.kind !== "live" ? o.stream ?? true : false)
  const resume = useRef(0)
  /** The next stream of this title starts where this one is. */
  const stay = () => { const v = vref.current; if (!S.live && v && v.currentTime > 0) resume.current = v.currentTime }
  const E = usePlayback({ vref, item, live: S.live, raw: S.raw, url: S.url, direct: S.direct, toProxy: S.toProxy, src: S.src, fallback: S.fallback && (() => { stay(); S.fallback!() }), toFile: S.toFile && (() => { stay(); S.toFile!() }), filed: S.filed, onRestart: () => stay() })
  const fromStart = useRef(o.start ? item.id : "")
  useTracking({ vref, item, live: S.live, more: idx < queue.length - 1, src: S.src, plex: S.plex, jf: S.jf, resume, fromStart, meas: E.meas, statsRef: E.statsRef })
  const [flash, fire] = useFlash()
  const T = useTracks({ vref, item, S, E, picked, setPicked: (p) => setPick({ ...p, id: item.id }), resume, onAuto: (name) => fire("sub", name) })
  useSidecar(vref, T.sidecar, T.offset ?? 0)
  const X = useExtras(item, S.live, S.plex, S.jf)
  const { autoSkip } = usePrefs()

  const live = S.live
  const episode = !live && isEpisode(item.id)
  const hasNext = episode && idx < queue.length - 1
  const hidden = useApp((s) => s.settings.playerHide) // Player studio (studio.ts)
  const shows = (part: PlayerPart) => !hidden?.includes(part)
  const tabs = (["episodes", "av", "playback", "info"] as Tab[]).filter((k) => (k === "av" ? true : shows(k) && (k !== "episodes" || episode))) // "av" hides its button only
  const nextBanner = useApp((s) => s.settings.nextBanner ?? true), autoAll = useApp((s) => s.settings.autoNext ?? true)
  const noAuto = useApp((s) => s.settings.noAutoShows) ?? [], showKey = item.series ?? item.group
  const autoNext = autoAll && !noAuto.includes(showKey)
  const [dur, setDur] = useState(0) // the title's length, for the credits-timed Next card
  const advance = () => { setIdx((i) => Math.min(i + 1, qref.current.length - 1)); V.showBanner() }
  const nu = useNextUp({ vref, enabled: hasNext && nextBanner && shows("nextUp"), itemId: item.id, onNext: advance, auto: autoNext, at: creditsAt(X.markers, dur) })
  const nextOn = hasNext && nu.show
  const skip = useSkip({
    vref, itemId: item.id, server: X.markers, episode, live, auto: autoSkip, hasNext, onNext: () => nu.skip(),
    onAuto: (m) => fire("fwd", t(`player.skipped.${m.kind}`)),
  })

  /* ---------- what is on screen ---------- */
  const V = useView({ itemId: item.id, tabs, hold: E.paused, err: !!E.err })
  const listing = useRef(false)
  useEffect(() => {
    if (S.stream.needs) { listing.current = true; V.openLayer("streams") }
    else if (listing.current) { listing.current = false; V.closeLayer() }
  }, [S.stream.needs, item.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- transport ---------- */
  const play = () => { void vref.current?.play().catch(playRefused({ name: item.name })); fire("play") }
  const pause = () => { vref.current?.pause(); fire("pause") }
  const toggle = () => (vref.current?.paused ? play() : pause())
  const seek = (d: number) => {
    const v = vref.current
    if (!v || live) return
    v.currentTime = Math.min(Math.max(0, v.currentTime + d), v.duration || 1e9)
    fire(d < 0 ? "back" : "fwd", `${d < 0 ? "-" : "+"}${fmt.digits(Math.abs(d))}`)
  }
  const seekTo = (f: number) => { const v = vref.current; if (v && v.duration > 0) v.currentTime = f * v.duration }
  const seekAt = (s: number) => { const v = vref.current; if (v && v.duration > 0) v.currentTime = Math.min(Math.max(0, s), v.duration - 0.5) }

  /* the preview seek: the D-pad ramp (TV) and a touch drag move a pending target the scrubber shows (time + thumbnail); the video
     jumps once, when the presses rest SEEK_COMMIT_MS, on OK, or when the finger lifts. One jump = one rebuffer, not twenty. */
  const [pend, setPend] = useState<number | null>(null)
  const pendRef = useRef<{ to: number; dir: 1 | -1; n: number; from: number } | null>(null)
  const pendT = useRef(0)
  const commitSeek = () => {
    clearTimeout(pendT.current)
    const p = pendRef.current, v = vref.current
    pendRef.current = null; setPend(null)
    if (p && v) v.currentTime = p.to
  }
  const cancelSeek = () => { clearTimeout(pendT.current); pendRef.current = null; setPend(null) }
  const rampSeek = (dir: 1 | -1) => {
    const v = vref.current
    if (!v || live || !(v.duration > 0)) return
    const p = pendRef.current
    const n = p && p.dir === dir ? p.n + 1 : 0
    const from = p?.from ?? v.currentTime
    const to = nextSeek(p?.to ?? v.currentTime, dir, n, v.duration)
    pendRef.current = { to, dir, n, from }; setPend(to)
    const d = to - from
    fire(d < 0 ? "back" : "fwd", `${d < 0 ? "-" : "+"}${mmss(Math.abs(d))}`)
    clearTimeout(pendT.current); pendT.current = window.setTimeout(commitSeek, SEEK_COMMIT_MS)
  }
  const previewSeek = (to: number) => {
    const v = vref.current
    if (!v || live || !(v.duration > 0)) return
    const from = pendRef.current?.from ?? v.currentTime
    const c = Math.min(Math.max(0, to), v.duration - 0.5)
    pendRef.current = { to: c, dir: c < from ? -1 : 1, n: 0, from }; setPend(c)
  }
  useEffect(() => { cancelSeek() }, [item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(pendT.current), [])

  /** Tune / switch to another queue position; a different category honours its PIN lock. */
  const prevCh = useRef<Item | null>(null) // live: the channel before this one (recall)
  const go = useCallback((j: number) => {
    const qq = qref.current, to = qq[j]
    if (!to) return
    const run = () => { if (to.kind === "live") prevCh.current = qq[idxRef.current] ?? null; setIdx(j); V.showBanner() }
    if (to.group !== qq[idxRef.current]?.group) guardRef.current(to, run)
    else run()
  }, [V.showBanner]) // eslint-disable-line react-hooks/exhaustive-deps
  const guardRef = useRef(guard)
  guardRef.current = guard
  const zap = useCallback((d: number) => { const n = qref.current.length; go((idxRef.current + d + n) % n) }, [go])
  const next = () => (live ? zap(1) : idx < queue.length - 1 && go(idx + 1))
  const prev = () => (live ? zap(-1) : idx > 0 && go(idx - 1))
  /** Play another item: in the queue already (an episode, a channel of the list) or a new queue; the route follows so a refresh keeps it. */
  const playItem = (i: Item, list?: Item[], start?: boolean) => {
    if (start) fromStart.current = i.id
    const k = qref.current.findIndex((x) => x.id === i.id)
    if (k >= 0) { go(k); return }
    const nq = list && list.some((x) => x.id === i.id) ? list : [i]
    const j = nq.findIndex((x) => x.id === i.id)
    guard(i, () => {
      if (i.kind === "live") prevCh.current = qref.current[idxRef.current] ?? null
      setQueue(nq); setIdx(j); V.showBanner()
      useRoute.getState().replace("player", { queue: nq, index: j })
    })
  }
  /** Live: back to the channel watched before this one. */
  const recall = () => { const c = prevCh.current; if (live && c && c.id !== item.id) playItem(c, qref.current.some((x) => x.id === c.id) ? qref.current : undefined) }
  const [hasRecall, setHasRecall] = useState(false)
  useEffect(() => { setHasRecall(live && !!prevCh.current && prevCh.current.id !== item.id) }, [item.id, live])

  /* live catch-up (Xtream tv_archive): Start over = the programme on now from its start; Back to live drops it */
  const prog = useProgramme(item, live && !!item.archive)
  const canStartOver = live && !!item.archive && S.src?.type === "xtream" && !!prog.current
  const startOver = () => {
    const c = prog.current
    if (!canStartOver || !c) return
    setShift({ id: item.id, start: shiftStamp(c.start, c.tz ?? 0), minutes: shiftMinutes(c.start, Date.now(), item.archive!) })
    fire("back", t("player.startOver"))
  }
  const toLive = () => { if (shift) { setShift(null); fire("fwd", t("player.live")) } }
  useEffect(() => { setShift((s) => (s && s.id !== item.id ? null : s)) }, [item.id])

  /* typed channel number (live) */
  const [num, setNum] = useState("")
  const numRef = useRef(""), numT = useRef(0)
  const digit = (d: number) => {
    numRef.current = (numRef.current + d).slice(-4)
    setNum(numRef.current)
    clearTimeout(numT.current)
    numT.current = window.setTimeout(() => {
      const n = numRef.current, qq = qref.current
      numRef.current = ""; setNum("")
      const k = qq.findIndex((x) => x.num === +n)
      const j = k >= 0 ? k : +n - 1
      if (j >= 0 && j < qq.length) go(j)
    }, 1500)
  }
  useEffect(() => () => clearTimeout(numT.current), [])

  /* ---------- volume, brightness, picture, speed, quality, sleep ---------- */
  const [vol, setVolState] = useState(() => prefs().vol)
  const [muted, setMuted] = useState(() => prefs().muted)
  useEffect(() => { const v = vref.current, p = prefs(); if (v) { v.volume = p.vol; v.muted = p.muted } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /** Quieter while Leen talks: not the viewer's choice, so not saved as one. */
  const full = useRef<number | null>(null)
  const duck = useCallback((on: boolean) => {
    const v = vref.current
    if (!v || on === (full.current !== null)) return
    if (on) { full.current = v.volume; v.volume *= 0.3 } else { v.volume = full.current!; full.current = null }
  }, [vref])
  const onVolumeChange = () => { const v = vref.current; if (!v || full.current !== null) return; setVolState(v.volume); setMuted(v.muted); setPrefs({ vol: v.volume, muted: v.muted }) }
  const pct = (x: number) => `${fmt.digits(Math.round(x * 100))}%`
  const setVolume = (x: number, show = true) => {
    const v = vref.current
    if (!v) return
    v.volume = Math.min(1, Math.max(0, x)); v.muted = v.volume === 0
    if (show) fire(v.muted ? "mute" : "vol", v.muted ? "" : pct(v.volume))
  }
  const toggleMute = () => {
    const v = vref.current
    if (!v) return
    if (v.muted || v.volume === 0) { v.muted = false; if (v.volume === 0) v.volume = 0.5 } else v.muted = true
    fire(v.muted ? "mute" : "vol", v.muted ? "" : pct(v.volume))
  }
  // brightness of the picture (touch swipe on the start half): a CSS filter on the <video>, this session only. 0..1, 0.6 = as is.
  const [bright, setBrightState] = useState(0.6)
  const setBright = (x: number, show = false) => { const b = Math.min(1, Math.max(0, x)); setBrightState(b); if (show) fire("bright", pct(b)) } // the drag shows its own level (GestureOsd)
  const [fit, setFitState] = useState(() => prefs().fit)
  const setFit = (i: number) => { setFitState(i); setPrefs({ fit: i }) }
  const [speed, setSpeedState] = useState(() => prefs().speed)
  const setSpeed = (n: number) => { const v = vref.current; if (v) { v.defaultPlaybackRate = n; v.playbackRate = n } setSpeedState(n); setPrefs({ speed: n }) }
  /** Hold for 2x (touch long press, desktop held `>`): the rate goes back to the picked speed on release. */
  const [fast, setFast] = useState(false)
  const holdFast = (on: boolean) => {
    const v = vref.current
    if (!v || live || on === fast) return
    v.playbackRate = on ? 2 : speed; setFast(on)
  }
  // the clock over the video (on by default; a device preference, like the aspect and the speed)
  const [clock, setClockState] = useState(() => prefs().clock)
  const setClock = (on: boolean) => { setClockState(on); setPrefs({ clock: on }) }
  const setQuality = (nq: StreamQ) => {
    if (nq.id === q.id) return
    const v = vref.current
    if (v && v.currentTime > 0) resume.current = v.currentTime // the new stream resumes where this one is
    if (S.plex) plexStopTranscode(S.plex, item)
    if (S.jf) jellyfinStopTranscode(S.jf, item)
    setQ((lastQ = nq))
  }
  const [sleepAt, setSleepAt] = useState<number | null>(null)
  const [sleepMin, setSleepMin] = useState(0) // SLEEP_END = when this title ends
  const setSleep = (n: number) => {
    setSleepMin(n); setSleepAt(n > 0 ? Date.now() + n * 60000 : null)
    fire("clock", n > 0 ? t("player.sleep.min", { n }) : n === SLEEP_END ? t("player.sleep.end") : t("player.off"))
  }
  /** Subtitles on / off in one press (keyboard V, the subtitle chip long press): the last picked track, else the first one. */
  const lastSub = useRef(-1)
  useEffect(() => { if (T.subSel >= 0) lastSub.current = T.subSel }, [T.subSel])
  const toggleSubs = () => {
    if (T.subSel !== -1) { T.pickSub(-1); return fire("sub", t("player.off")) }
    const to = T.subs.find((x) => x.id === lastSub.current) ?? T.subs[0]
    if (to) { T.pickSub(to.id); fire("sub", to.label) } else V.openPanel("av")
  }

  /* ---------- favorites, auto-play per show ---------- */
  const isFav = useApp((s) => !!s.profileId && !!s.data[s.profileId]?.favs.includes(item.id))
  const toggleFav = () => useApp.getState().toggleFav(item.id)
  const toggleShowAuto = () => useApp.getState().setSettings({ noAutoShows: noAuto.includes(showKey) ? noAuto.filter((k) => k !== showKey) : [...noAuto, showKey] })

  /* live: grouped variants of this channel (Settings > Sources > Group channel versions) */
  const vp = useCatalog((s) => (live ? s.primaryOf.get(item.id) ?? s.byId.get(item.id) : undefined))
  const sources = useApp((s) => s.sources)
  const variants = vp?.alts?.length ? [vp, ...vp.alts].map((v) => ({ item: v, src: sources.length > 1 ? sources.find((x) => x.id === srcOfId(v.id))?.name : undefined })) : []
  const pickVariant = (v: Item) => playItem(v, queue.map((x, i) => (i === idx ? v : x)))

  /* ---------- screen: fullscreen, rotation, picture in picture, cast, wake lock; multiview ---------- */
  const scr = useScreen({ vref, item, live, url: S.url, raw: S.raw, paused: E.paused, err: !!E.err })
  const multi = () => { useMulti.getState().add(item.id); useRoute.getState().go("multi") }
  // leaving for another page stops playback (player/host.tsx)
  const details = (id: string) => useRoute.getState().replace("detail", { id })
  const person = (c: { id?: string; name: string }) => useRoute.getState().replace("person", { id: c.id, name: c.name })

  /* ---------- session: stop, sleep, host, new episodes, media session ---------- */
  const stop = () => { back(); closePlayer() }
  const stopRef = useRef(stop)
  stopRef.current = stop
  useEffect(() => {
    if (!sleepAt) return
    const id = window.setTimeout(() => { vref.current?.pause(); setSleepMin(0); setSleepAt(null); stopRef.current() }, Math.max(0, sleepAt - Date.now()))
    return () => clearTimeout(id)
  }, [sleepAt]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { usePlayerHost.setState({ cur: { queue, index: idx } }) }, [queue, idx])
  // the picture sits still (paused, no sheet over it): the screen saver may take the screen (components/tv/screensaver.tsx)
  useEffect(() => { usePlayerHost.setState({ paused: E.paused && V.layer === "none" && !E.err }) }, [E.paused, V.layer, E.err])
  // a new episode of the playing show (lib/new-episodes.ts) joins the queue, so the Next card picks it up
  useEffect(() => {
    const f = (e: Event) => {
      const { series, items } = (e as NewEpisodesEvent).detail
      setQueue((qq) => (qq.some((i) => i.series === series) ? [...qq, ...items.filter((n) => !qq.some((i) => i.id === n.id))] : qq))
    }
    window.addEventListener("leen:episodes", f)
    return () => window.removeEventListener("leen:episodes", f)
  }, [])
  const { title, sub } = describe(item, t)
  useMediaSession({ vref, item, title, sub, live, play, pause, seek, seekTo: seekAt, next: live || hasNext ? next : undefined, prev: live || (episode && idx > 0) ? prev : undefined })

  /* ---------- <video> events the player owns ---------- */
  const video = {
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const v = e.currentTarget
      if (resume.current) v.currentTime = resume.current
      v.defaultPlaybackRate = v.playbackRate = live ? 1 : speed
      setDur(isFinite(v.duration) ? v.duration : 0)
    },
    onVolumeChange: onVolumeChange,
    onEnded: () => {
      if (sleepMin === SLEEP_END) { setSleepMin(0); return stop() }
      if (idx < queue.length - 1) { if (!hasNext || (autoNext && !nu.blocked.current)) advance(); else V.poke() } // Cancel on the Next card also stops the auto-advance
      else stop()
    },
    ...E.handlers,
  }

  return {
    item, queue, idx, live, episode, shows, tabs, S, E, T, X,
    /* a pause with nothing over the picture: the dock shows the title's metadata instead of its head (paused.tsx) */
    stopped: shows("pausedInfo") && E.paused && V.layer === "none" && !E.err && !nextOn,
    ...V,
    /* closing the streams with none picked leaves: there is nothing to play */
    closeLayer: () => (S.stream.needs ? back() : V.closeLayer()),
    num, flash, fire,
    play, pause, toggle, seek, seekTo, seekAt, zap, next, prev, go, playItem, digit, stop, leave: back,
    pend, rampSeek, previewSeek, commitSeek, cancelSeek,
    recall, recallName: hasRecall ? prevCh.current?.name ?? "" : "", canStartOver, shifted: S.shifted, startOver, toLive,
    vol, muted, setVolume, toggleMute, duck, bright, setBright, fit, setFit, cycleFit: () => setFit((fit + 1) % FITS.length),
    speed, setSpeed, fast, holdFast, clock, setClock, q, setQuality, sleepMin, sleepAt, setSleep, toggleSubs,
    isFav, toggleFav, autoAll, autoNext, toggleShowAuto, variants, pickVariant,
    ...scr, multi, details, person,
    // a server marker floats over clean video (and takes TV focus); the fixed intro guess only shows with the controls, as before
    nextOn, nextItem: queue[idx + 1], nu, skip: shows("skip") && !nextOn && skip.marker && (!skip.marker.guess || V.chrome) ? skip : null,
    video, guard,
  }
}
export type P = ReturnType<typeof usePlayer>
