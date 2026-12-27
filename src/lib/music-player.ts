// Music that plays on while the app is browsed: a queue on one <audio> element. A video takes over, so it stops the music.
import { create } from "zustand"
import { logError } from "./errlog"
import { trackUrl } from "./music-photos"
import type { MediaItem } from "./music-photos-pure"
import { useRoute } from "./nav"
import { useTrailer } from "@/components/TrailerModal"

type State = { queue: MediaItem[]; index: number; playing: boolean; pos: number; dur: number; failed?: string }
export const useMusic = create<State>(() => ({ queue: [], index: 0, playing: false, pos: 0, dur: 0 }))

/** Tracks that may fail in a row before the queue is given up. */
const MISSES = 3
/** "Previous" this far into a track starts it again. */
const RESTART_S = 3
let misses = 0
let audio: HTMLAudioElement | undefined

const session = () => ("mediaSession" in navigator ? navigator.mediaSession : undefined)
const HANDLERS: [MediaSessionAction, (() => void) | null][] = [
  ["play", () => void audio?.play()],
  ["pause", () => audio?.pause()],
  ["previoustrack", () => previousTrack()],
  ["nexttrack", () => nextTrack()],
  ["stop", () => stopMusic()],
]
function mediaKeys(on: boolean) {
  const m = session()
  if (!m) return
  for (const [name, run] of HANDLERS) try { m.setActionHandler(name, on ? run : null) } catch { /* an action this browser does not know */ }
}

function element() {
  if (audio) return audio
  const a = new Audio()
  a.addEventListener("play", () => useMusic.setState({ playing: true }))
  a.addEventListener("pause", () => useMusic.setState({ playing: false }))
  a.addEventListener("playing", () => { misses = 0 })
  // whole seconds: the bar is not redrawn four times a second
  a.addEventListener("timeupdate", () => { const pos = Math.floor(a.currentTime); if (pos !== useMusic.getState().pos) useMusic.setState({ pos }) })
  a.addEventListener("durationchange", () => { if (Number.isFinite(a.duration)) useMusic.setState({ dur: Math.round(a.duration) }) })
  a.addEventListener("ended", () => nextTrack())
  a.addEventListener("error", () => {
    const t = current()
    if (!t || !a.getAttribute("src")) return
    logError(new Error(`media error ${a.error?.code}`), { kind: "playback", level: "warn", ctx: `Music: ${t.title} did not play` })
    // one bad file is skipped; a server that answers nothing is not asked forty times
    if (++misses < MISSES) nextTrack()
    else stopMusic()
    useMusic.setState({ failed: t.title })
  })
  return (audio = a)
}

const current = () => { const s = useMusic.getState(); return s.queue[s.index] }

function jump(index: number) {
  const t = useMusic.getState().queue[index]
  if (!t) return
  const a = element()
  useMusic.setState({ index, pos: 0, dur: t.dur ?? 0, failed: undefined })
  try { a.src = trackUrl(t) } catch (e) { logError(e, { level: "warn", ctx: "Music" }); return stopMusic() }
  a.play().catch(() => useMusic.setState({ playing: false })) // refused without a gesture: the bar's button plays it
  const m = session()
  if (m) m.metadata = new MediaMetadata({ title: t.title, artist: t.sub ?? "", artwork: t.art ? [{ src: t.art }] : [] })
}

export function playTracks(queue: MediaItem[], index: number) {
  misses = 0
  useMusic.setState({ queue })
  mediaKeys(true)
  jump(index)
}
export function toggleMusic() {
  const a = element()
  if (a.paused) void a.play().catch(() => {})
  else a.pause()
}
/** On to the next track; after the last one the music is over. */
export function nextTrack() {
  const { index, queue } = useMusic.getState()
  if (index + 1 < queue.length) jump(index + 1)
  else stopMusic()
}
export function previousTrack() {
  const { index } = useMusic.getState()
  if (audio && (index === 0 || audio.currentTime > RESTART_S)) audio.currentTime = 0
  else jump(index - 1)
}
export function stopMusic() {
  if (!useMusic.getState().queue.length) return
  audio?.pause()
  audio?.removeAttribute("src")
  audio?.load()
  useMusic.setState({ queue: [], index: 0, playing: false, pos: 0, dur: 0, failed: undefined })
  mediaKeys(false)
  const m = session()
  if (m) m.metadata = null
}

// a video page takes over; a trailer only interrupts
useRoute.subscribe((s) => { const top = s.stack[s.stack.length - 1]?.name; if (top === "player" || top === "multi") stopMusic() })
useTrailer.subscribe((s) => { if (s.cur) audio?.pause() })
