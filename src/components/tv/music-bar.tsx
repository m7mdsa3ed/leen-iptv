import { useEffect } from "react"
import { Music, Pause, Play, SkipBack, SkipForward, Square } from "lucide-react"
import { RoundButton } from "@/components/gtv"
import { useT } from "@/lib/i18n"
import { nextTrack, previousTrack, stopMusic, toggleMusic, useMusic } from "@/lib/music-player"
import { KEY } from "@/lib/nav"

/** What is playing, over the foot of every page while there is music; the remote's media keys drive it. */
export function MusicBar() {
  const t = useT()
  const track = useMusic((s) => s.queue[s.index])
  const playing = useMusic((s) => s.playing)
  const pos = useMusic((s) => s.pos)
  const dur = useMusic((s) => s.dur)
  const on = !!track
  useEffect(() => {
    if (!on) return
    document.documentElement.dataset.music = ""
    const onKey = (e: KeyboardEvent) => {
      // the photo viewer has these keys for itself
      if (e.defaultPrevented || document.querySelector("[data-modal]")) return
      if (e.keyCode === KEY.play || e.keyCode === KEY.pause) toggleMusic()
      else if (e.keyCode === KEY.stop) stopMusic()
      else if (e.keyCode === KEY.ff) nextTrack()
      else if (e.keyCode === KEY.rw) previousTrack()
      else return
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => { window.removeEventListener("keydown", onKey); delete document.documentElement.dataset.music }
  }, [on])
  if (!track) return null
  return (
    <div data-nav-group className="music-bar" role="region" aria-label={t("media.nowPlaying")}>
      <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-3">
        {track.art ? <img src={track.art} alt="" className="size-full object-cover" /> : <Music aria-hidden className="size-5 opacity-60" />}
      </div>
      <div className="min-w-0 flex-1">
        <div dir="auto" className="truncate text-sm font-medium">{track.title}</div>
        <div dir="auto" className="truncate text-xs text-muted-foreground">{track.sub}</div>
        <div dir="ltr" className="mt-1 h-1 rounded-full bg-fg-10"><div className="h-full rounded-full bg-accent-blue" style={{ width: `${dur ? Math.min(100, (pos / dur) * 100) : 0}%` }} /></div>
      </div>
      <div dir="ltr" className="flex shrink-0 gap-2">
        <RoundButton label={t("media.previous")} onClick={previousTrack}><SkipBack /></RoundButton>
        <RoundButton label={t(playing ? "media.pause" : "media.play")} onClick={toggleMusic}>{playing ? <Pause /> : <Play />}</RoundButton>
        <RoundButton label={t("media.next")} onClick={nextTrack}><SkipForward /></RoundButton>
        <RoundButton label={t("media.stop")} onClick={stopMusic}><Square /></RoundButton>
      </div>
    </div>
  )
}
