import { useState, type RefObject } from "react"
import { fmt, useT } from "@/lib/i18n"
import type { Marker } from "./features-pure"
import type { Thumb } from "./use-extras"
import { useVideoTime } from "./use-time"
import { mmss } from "./util"

/** One thumbnail over the bar: a tile of a sprite sheet (background offset) or a whole frame. */
function Preview({ th, at, time }: { th: Thumb; at: number; time: string }) {
  const tile = th.x !== undefined
  return (
    <span className="pl-thumbtip" style={{ left: `clamp(${th.w / 2}px, ${at * 100}%, calc(100% - ${th.w / 2}px))` }}>
      <span className="pl-thumbtip-img" style={{ width: th.w, aspectRatio: `${th.w} / ${th.h}`, ...(tile ? { backgroundImage: `url("${th.url}")`, backgroundPosition: `-${th.x}px -${th.y}px` } : {}) }}>
        {!tile && <img src={th.url} alt="" decoding="async" />}
      </span>
      <span className="pl-thumbtip-time">{time}</span>
    </span>
  )
}

/**
 * The one big scrubber, the full width of the dock: over its ends where it is of how long, and what is left with when that ends at
 * this `speed`; under them the bar. Focusable on TV (data-seek: Left/Right ramp the pending target, OK jumps
 * there or plays / pauses, see use-keys); pointer: drag anywhere on it, with the time (and a thumbnail when the server has them)
 * above; a mouse previews the time it hovers. Skip markers are ticks on the track; the buffered range is drawn behind the fill.
 * `pend` = a target the D-pad or a touch drag is choosing (the video has not jumped yet). Owns the timeupdate subscription, so
 * nothing else re-renders four times a second.
 */
export function Scrubber({ vref, on, speed, onSeek, onToggle, scrubbing, pend, thumb, markers }: {
  vref: RefObject<HTMLVideoElement | null>; on: boolean; speed: number; onSeek: (f: number) => void; onToggle: () => void; scrubbing: { current: boolean }
  pend: number | null; thumb: ((t: number) => Thumb | null) | null; markers: Marker[]
}) {
  const t = useT()
  const { cur, dur } = useVideoTime(vref, on)
  const [drag, setDrag] = useState<number | null>(null) // 0..1 under the pointer while dragging
  const [hover, setHover] = useState<number | null>(null) // 0..1 under a mouse that is not dragging: the time there is previewed
  const pf = pend !== null && dur ? Math.min(1, pend / dur) : null
  const p = drag ?? pf ?? (dur ? Math.min(1, cur / dur) : 0)
  const v = vref.current
  let buf = 0 // how far the buffer reaches past the playhead (the range that holds it), 0..1
  if (v && dur) for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= cur + 1 && v.buffered.end(i) >= cur) buf = Math.min(1, v.buffered.end(i) / dur)
  const tip = drag ?? pf ?? hover
  const shown = drag !== null ? drag * dur : pend ?? cur
  const left = Math.max(0, dur - shown)
  const th = tip !== null && dur > 0 && thumb ? thumb(tip * dur) : null
  const at = (e: React.PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) }
  const end = (e: React.PointerEvent<HTMLElement>) => { if (drag === null) return; onSeek(at(e)); setDrag(null); scrubbing.current = false }
  return (
    <div dir="ltr" data-ltr className="pl-scrub">
      <div className="pl-times">
        <span><b>{mmss(shown)}</b>{dur > 0 && <i>{`  /  ${mmss(dur)}`}</i>}</span>
        {dur > 0 && (
          <span>
            <bdi>{t("player.left", { time: mmss(left) })}</bdi>
            {left >= 30 && <span className="max-sm:hidden">{"  ·  "}<bdi>{t("player.endsAt", { time: fmt.time(new Date(Date.now() + (left / (speed || 1)) * 1000)) })}</bdi></span>}
          </span>
        )}
      </div>
      <button
        data-nav data-seek aria-label={t("player.seek")} aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(shown)} aria-valuetext={mmss(shown)} role="slider"
        className="pl-bar" data-pending={pend !== null ? "" : undefined}
        onClick={(e) => e.detail === 0 && onToggle()} // OK on the bar (keyboard click): play / pause, or jump to the pending target (use-keys)
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrubbing.current = true; setDrag(at(e)) }}
        onPointerMove={(e) => { if (drag !== null) setDrag(at(e)); else if (e.pointerType === "mouse") setHover(at(e)) }}
        onPointerLeave={() => setHover(null)}
        onPointerUp={end} onPointerCancel={end}
      >
        <span className="pl-track">
          {buf > p && <span className="pl-fill pl-buf" style={{ transform: `scaleX(${buf})` }} />}
          {hover !== null && drag === null && pf === null && <span className="pl-fill pl-hover" style={{ transform: `scaleX(${hover})` }} />}
          {pf !== null && dur > 0 && <span className="pl-fill pl-was" style={{ transform: `scaleX(${Math.min(1, cur / dur)})` }} />}
          <span className="pl-fill pl-goal" style={{ transform: `scaleX(${p})` }} />
          {dur > 0 && markers.filter((m) => !m.guess).map((m) => (
            <span key={`${m.kind}${m.start}`} aria-hidden className="pl-mark" data-kind={m.kind} style={{ left: `${(m.start / dur) * 100}%`, width: `${((Math.min(dur, m.end) - m.start) / dur) * 100}%` }} />
          ))}
          <span className="pl-knob" style={{ left: `${p * 100}%` }} />
          {tip !== null && dur > 0 && (th
            ? <Preview th={th} at={tip} time={mmss(tip * dur)} />
            : <span className="pl-bubble" style={{ left: `${tip * 100}%` }}>{mmss(tip * dur)}</span>)}
        </span>
      </button>
    </div>
  )
}
