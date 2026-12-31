import { useEffect, useRef, useState, type RefObject } from "react"
import { ArrowLeft, AudioLines, Cast, ChevronDown, ChevronUp, Expand, Gauge, History, Info, Keyboard, ListVideo, Lock, Mic, Minimize, MoonStar, PictureInPicture2, Radio, RotateCcw, RotateCw, RotateCwSquare, SkipBack, SkipForward, SlidersHorizontal, Star, Undo2, Volume2, VolumeX } from "lucide-react"
import { castSupported } from "@/lib/cast"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { canAsk, openAsk } from "@/voice/ask"
import { LiveHead } from "./live"
import { PausedInfo } from "./paused"
import { SPEEDS } from "./prefs"
import { Scrubber } from "./scrubber"
import { Chip, IconBtn, PlayPause } from "./ui"
import type { P } from "./use-player"
import { describe, speedLabel } from "./util"

/** What is playing, VOD: the title (series for an episode) over its line (S1 E3 · episode title / year · category).
 *  `top` = the compact copy in the top bar (desktop / tablet), beside Back. */
function Head({ p, top }: { p: P; top?: boolean }) {
  const t = useT()
  if (p.live) return <LiveHead item={p.item} />
  const { title, sub } = describe(p.item, t)
  return (
    <div className={top ? "pl-head pl-head-top" : "pl-head"}>
      <div dir="auto" className="pl-title pl-trunc">{title}</div>
      {sub && <div dir="auto" className="pl-sub pl-trunc">{sub}</div>}
    </div>
  )
}

/** The time, ticking on its own. */
function Now() {
  const [now, setNow] = useState(new Date())
  useT() // re-render on language switch (the time format follows it)
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(i) }, [])
  return <span dir="ltr" data-ltr>{fmt.time(now)}</span>
}

/** The time over clean video, top end (a device preference: Playback tab, Settings > Playback). Never focusable. */
export const VideoClock = () => <div aria-hidden className="pl-clock"><Now /></div>

/**
 * Everything over the video while it is "up": three bands, each on its own scrim.
 *  top     Back · what is playing (VOD; phones show it in the dock) · cast, picture in picture, favorite, rotate + fullscreen (touch) · the clock
 *  centre  the transport on touch: previous episode / channel, -10 s, play-pause (big), +10 s, next episode / channel
 *  dock    what is playing (live, phones) · the scrubber (VOD: times, marker ticks, thumbnails) · one row: transport (TV, desktop) and
 *          volume (desktop) · live: Start over / Live, back to the previous channel · speed and the panel chips (Episodes / Channels,
 *          Audio & subtitles, Playback, Info, sleep) · shortcuts + fullscreen (desktop)
 * Skip intro / credits floats above the dock on its own (overlays.tsx SkipButton), so it shows over clean video too.
 * Paused with nothing else on screen, the dock carries the title's metadata (paused.tsx) and the centre transport steps aside.
 * `dock` = what is playing alone (after a zap / a new episode) or with the controls (`on`). Hidden = faded out and not focusable.
 */
export function Chrome({ p, vref, tv, touch, dock, root }: { p: P; vref: RefObject<HTMLVideoElement | null>; tv: boolean; touch: boolean; dock: boolean; root: () => HTMLElement | null }) {
  const t = useT()
  const on = p.chrome && p.layer === "none"
  const desk = !tv && !touch
  const phone = useMode() === "mobile"
  const topHead = !p.live && !phone && !p.stopped // a title stands beside Back; a channel (logo, programme) needs the dock's room
  const ref = useRef<HTMLDivElement>(null)

  /* the floating cards and the subtitles sit above the dock: its height (without the scrim on top) as --pl-dock on the root */
  useEffect(() => {
    const el = ref.current, r = root()
    if (!el || !r || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => r.style.setProperty("--pl-dock", `${el.offsetHeight - parseFloat(getComputedStyle(el).paddingTop)}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const play = <PlayPause paused={p.E.paused} />
  const playLabel = p.E.paused ? t("player.play") : t("player.pause")
  const lbl = (s: string) => <span className="pl-chip-lbl">{s}</span>
  const hasPrev = p.episode && p.idx > 0
  const hasNext = p.episode && !!p.nextItem
  const nextSpeed = () => { const i = (SPEEDS as readonly number[]).indexOf(p.speed); p.setSpeed(SPEEDS[(i + 1) % SPEEDS.length]) }
  return (
    <>
      <div data-on={on || (dock && topHead) ? "" : undefined} data-bare={on ? undefined : ""} data-controls className="pl-layer pl-top">
        <IconBtn label={t("player.back")} onClick={p.leave}><ArrowLeft className="rtl-flip" /></IconBtn>
        <div className="min-w-0 flex-1">{topHead && <Head p={p} top />}</div>
        <div className="pl-cluster">
          {canAsk() && <IconBtn label={t("ask.title")} onClick={() => openAsk()}><Mic /></IconBtn>}
          {!tv && <>
            {touch && <IconBtn label={t("player.favorite")} on={p.isFav} onClick={p.toggleFav}><Star className={p.isFav ? "fill-current" : ""} /></IconBtn>}
            {castSupported() && <IconBtn label={t("player.cast")} on={p.casting} onClick={() => void p.cast()}><Cast /></IconBtn>}
            {p.canPip && !phone && <IconBtn label={t("player.pip")} on={p.pip} onClick={p.togglePip}><PictureInPicture2 /></IconBtn>}
            {touch && <IconBtn label={t("player.lock")} onClick={() => { p.lock(true); p.fire("lock", t("player.locked")) }}><Lock /></IconBtn>}
            {touch && p.canTurn && <IconBtn label={t("player.rotate")} onClick={() => p.rotate(root())}><RotateCwSquare /></IconBtn>}
            {touch && <IconBtn label={t(p.fs ? "player.exitFullscreen" : "player.fullscreen")} onClick={() => p.toggleFs(root())}>{p.fs ? <Minimize /> : <Expand />}</IconBtn>}
          </>}
        </div>
        {!phone && <div aria-hidden className="pl-now"><Now /></div>}
      </div>

      {touch && (
        <div data-on={on && !p.stopped ? "" : undefined} dir="ltr" data-ltr className="pl-layer pl-center">
          {p.live
            ? <IconBtn label={t("player.previous")} onClick={() => p.zap(-1)}><ChevronDown /></IconBtn>
            : p.episode && p.shows("prevEp") && <IconBtn label={t("player.prevEpisode")} onClick={p.prev} disabled={!hasPrev} className="pl-side"><SkipBack className="fill-current" /></IconBtn>}
          {!p.live && p.shows("back10") && <IconBtn label={t("player.back10")} onClick={() => p.seek(-10)}><RotateCcw /></IconBtn>}
          <IconBtn size="lg" label={playLabel} onClick={p.toggle}>{play}</IconBtn>
          {!p.live && p.shows("fwd10") && <IconBtn label={t("player.forward10")} onClick={() => p.seek(10)}><RotateCw /></IconBtn>}
          {p.live
            ? <IconBtn label={t("player.next")} onClick={() => p.zap(1)}><ChevronUp /></IconBtn>
            : p.episode && p.shows("nextEp") && <IconBtn label={t("player.nextEpisode")} onClick={p.next} disabled={!hasNext} className="pl-side"><SkipForward className="fill-current" /></IconBtn>}
        </div>
      )}

      <div ref={ref} data-on={dock && (on || !topHead) ? "" : undefined} data-controls className="pl-layer pl-dock" data-paused={p.stopped ? "" : undefined}
        onPointerEnter={() => (p.hover.current = true)} onPointerLeave={() => (p.hover.current = false)}>
        {p.stopped ? <PausedInfo p={p} /> : !topHead && <Head p={p} />}
        <div data-on={on ? "" : undefined} className="pl-dock-ctrls">
          {!p.live && <Scrubber vref={vref} on={on} speed={p.speed} onSeek={p.seekTo} onToggle={p.toggle} scrubbing={p.scrubbing} pend={p.pend} thumb={p.X.thumb} markers={p.X.markers} />}
          <div className="pl-ctrls">
            {!touch && !(tv && p.live) && (
              <div dir="ltr" data-ltr data-nav-group className="pl-cluster">
                <IconBtn label={playLabel} onClick={p.toggle}>{play}</IconBtn>
                {p.live ? <>
                  <IconBtn label={t("player.previous")} onClick={() => p.zap(-1)}><ChevronDown /></IconBtn>
                  <IconBtn label={t("player.next")} onClick={() => p.zap(1)}><ChevronUp /></IconBtn>
                </> : <>
                  {p.shows("back10") && <IconBtn label={t("player.back10")} onClick={() => p.seek(-10)}><RotateCcw /></IconBtn>}
                  {p.shows("fwd10") && <IconBtn label={t("player.forward10")} onClick={() => p.seek(10)}><RotateCw /></IconBtn>}
                </>}
                {hasPrev && p.shows("prevEp") && <IconBtn label={t("player.prevEpisode")} onClick={p.prev}><SkipBack className="fill-current" /></IconBtn>}
                {hasNext && p.shows("nextEp") && <IconBtn label={t("player.nextEpisode")} onClick={p.next}><SkipForward className="fill-current" /></IconBtn>}
              </div>
            )}
            {desk && (
              <div dir="ltr" data-ltr className="pl-cluster pl-volume">
                <IconBtn label={t("player.mute")} onClick={p.toggleMute}>{p.muted || !p.vol ? <VolumeX /> : <Volume2 />}</IconBtn>
                <input type="range" aria-label={t("player.volume")} min={0} max={1} step={0.05} value={p.muted ? 0 : p.vol} onChange={(e) => p.setVolume(+e.target.value, false)} className="pl-vol" />
              </div>
            )}
            {p.live && (p.canStartOver || p.shifted || p.recallName) && (
              <div data-nav-group className="pl-cluster">
                {p.shifted
                  ? <Chip on icon={<Radio />} onClick={p.toLive}>{t("player.backToLive")}</Chip>
                  : p.canStartOver && <Chip icon={<History />} onClick={p.startOver}>{t("player.startOver")}</Chip>}
                {p.recallName && <Chip aria-label={t("player.backTo", { name: p.recallName })} icon={<Undo2 className="rtl-flip" />} onClick={p.recall}><span dir="auto" className="pl-chip-lbl pl-trunc max-w-[16rem]">{t("player.backTo", { name: p.recallName })}</span></Chip>}
              </div>
            )}
            <div data-nav-group className="pl-cluster pl-chips">
              {!p.live && p.shows("speed") && <Chip aria-label={`${t("player.speed")} ${speedLabel(p.speed)}`} on={p.speed !== 1} icon={<Gauge />} onClick={nextSpeed}>{lbl(speedLabel(p.speed))}</Chip>}
              {p.tabs.includes("episodes") && <Chip data-tabchip="episodes" aria-label={t("player.more.episodes")} icon={<ListVideo />} onClick={() => p.openPanel("episodes")}>{lbl(t("player.more.episodes"))}</Chip>}
              {p.live && <Chip data-tabchip="channels" aria-label={t("player.channels")} icon={<ListVideo />} onClick={() => p.openLayer("channels")}>{lbl(t("player.channels"))}</Chip>}
              {p.shows("av") && <Chip data-tabchip="av" aria-label={t("player.av")} icon={<AudioLines />} dot={!!p.T.ext || p.T.subSel >= 0} onClick={() => p.openPanel("av")}>{lbl(t("player.av"))}</Chip>}
              {p.shows("playback") && <Chip data-tabchip="playback" aria-label={t("player.tab.playback")} icon={<SlidersHorizontal />} onClick={() => p.openPanel("playback")}>{lbl(t("player.tab.playback"))}</Chip>}
              {p.shows("info") && <Chip data-tabchip="info" aria-label={t("player.tab.info")} icon={<Info />} onClick={() => p.openPanel("info")}>{lbl(t("player.tab.info"))}</Chip>}
              {p.sleepMin !== 0 && p.shows("playback") && <Chip data-tabchip="playback" aria-label={t("player.sleep.title")} icon={<MoonStar />} dot onClick={() => p.openPanel("playback")}>{lbl(p.sleepMin > 0 ? t("player.sleep.min", { n: p.sleepMin }) : t("player.sleep.end"))}</Chip>}
            </div>
            {desk && (
              <div className="pl-cluster">
                <IconBtn label={t("player.help.title")} onClick={() => p.openLayer("help")}><Keyboard /></IconBtn>
                <IconBtn label={t(p.fs ? "player.exitFullscreen" : "player.fullscreen")} onClick={() => p.toggleFs(root())}>{p.fs ? <Minimize /> : <Expand />}</IconBtn>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
