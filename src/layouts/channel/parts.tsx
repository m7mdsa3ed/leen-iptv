import { memo, useCallback, useEffect, useRef, useState } from "react"
import { Play, Star } from "lucide-react"
import { Logo } from "@/components/tv/ui"
import { liveRowMenu } from "@/components/tv/groups"
import { Pill } from "@/components/gtv"
import { SourceBadge } from "../common/source-ui"
import { useProgramme, type Programme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/types"

/** A value waited on for a moment, so a run of D-pad presses does not fetch a guide per channel passed. */
export function useSettled<T>(v: T, ms: number) {
  const [s, setS] = useState(v)
  useEffect(() => { const id = window.setTimeout(() => setS(v), ms); return () => clearTimeout(id) }, [v, ms])
  return s
}

/** The clock of a page that draws time: ticks every 30 s. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

/** Channel number in dot-matrix LED digits (three wide, like a set-top box display). */
export const Led = ({ n, className }: { n?: number | string; className?: string }) => (
  <span dir="ltr" aria-hidden className={cn("ch-led", className)}>{n != null && n !== "" ? fmt.digits(String(n).padStart(3, "0")) : "- - -"}</span>
)

export const span = (p: Programme) => `${fmt.time(p.start)} - ${fmt.time(p.end)}`

/** What a guide row already learnt (now / next), kept while the page lives so a row keeps its blocks after focus moves on. */
export type Known = { current?: Programme; next?: Programme }
export function useKnown() {
  const ref = useRef(new Map<string, Known>())
  const [, bump] = useState(0)
  const put = useCallback((id: string, k: Known) => {
    const old = ref.current.get(id)
    if (old && old.current === k.current && old.next === k.next) return
    ref.current.set(id, k)
    bump((n) => n + 1)
  }, [])
  return { get: (id: string) => ref.current.get(id), put }
}

/** One channel line of the Home list: LED number, logo, name, source, favourite. Focus / hover tunes the monitor; OK plays it. */
export const ChannelRow = memo(function ChannelRow({ item: i, fav, on, onPick, onOpen, onFav, mode }: { item: Item; fav: boolean; on: boolean; onPick: (i: Item) => void; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string }) {
  return (
    <button type="button" data-nav data-pill aria-current={on ? "true" : undefined} onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} className="ch-row">
      <Led n={i.num} />
      <Logo item={i} className="ch-row-logo" />
      <span dir="auto" className="min-w-0 flex-1 truncate">{i.name}</span>
      <span dir="auto" className="ch-row-group">{i.group}</span>
      <SourceBadge item={i} dot />
      {fav && <Star aria-hidden className="ch-fav" />}
    </button>
  )
})

/** A quick strip (Recent / Favourites): small channel keys in one horizontal row. */
export function Strip({ title, items, mode, onPick, onOpen, onFav }: { title: string; items: Item[]; mode: string; onPick: (i: Item) => void; onOpen: (i: Item, from: Item[]) => void; onFav: (i: Item) => void }) {
  return (
    <section className="ch-strip-wrap" aria-label={title}>
      <h2 className="ch-label">{title}</h2>
      <div data-nav-group data-scroll-x className="ch-strip no-scrollbar">
        {items.map((i) => (
          <button key={i.id} type="button" data-nav data-pill onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i, items)} {...liveRowMenu(i, mode, onFav)} className="ch-key">
            <Logo item={i} className="ch-key-logo" />
            <span className="min-w-0">
              <Led n={i.num} className="ch-led-sm" />
              <span dir="auto" className="block truncate">{i.name}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** The monitor: the tuned channel on a 16:9 screen (logo card, LIVE tally, LED number), then On air (title, times, progress, plot) and Up next.
    Only this one channel asks for a guide (`useProgramme`). `compact` = phones: one card, no screen. */
export function Monitor({ item, onOpen, compact }: { item: Item; onOpen: (i: Item) => void; compact?: boolean }) {
  const t = useT()
  const tv = useMode() === "tv"
  const { ready, current, next, pct } = useProgramme(item)
  return (
    <section key={item.id} aria-label={item.name} aria-live="polite" className={cn("ch-deck m-fade", compact && "ch-deck-compact")}>
      <div className="ch-screen">
        <Logo item={item} className="ch-screen-logo" />
        <span className="ch-tally"><span aria-hidden className="ch-lamp" />{t("ch.shell.onAir")}</span>
        <Led n={item.num} className="ch-screen-num" />
      </div>
      <div className="ch-info">
        <div className="flex min-w-0 items-center gap-3">
          <span dir="auto" className="ch-eyebrow truncate">{item.group}</span>
          <SourceBadge item={item} />
        </div>
        <h2 dir="auto" className="ch-info-title">{item.name}</h2>
        {!ready ? (
          <div role="status" aria-label={t("ch.guide.loading")} className="mt-3 space-y-2"><div className="skel h-3 w-24" /><div className="skel h-5 w-3/4" /><div className="skel h-2 w-1/2" /></div>
        ) : current ? (
          <div className="ch-now">
            <div className="ch-label">{t("ch.live.onNow")}</div>
            <div dir="auto" className="ch-prog">{current.title}</div>
            <div className="ch-times">
              <bdi dir="ltr">{span(current)}</bdi>
              <span dir="ltr" aria-hidden className="ch-bar-track"><span style={{ transform: `scaleX(${pct / 100})` }} /></span>
            </div>
            {current.plot && !compact && <p dir="auto" className="ch-plot">{current.plot}</p>}
            {next && <div dir="auto" className="ch-next"><span className="ch-label me-2">{t("ch.live.next")}</span><bdi dir="ltr" className="me-2 tabular-nums">{fmt.time(next.start)}</bdi>{next.title}</div>}
          </div>
        ) : <p className="ch-muted mt-3">{t("ch.live.noGuide")}</p>}
        <div className="ch-info-foot">
          {!tv && <Pill variant="primary" onClick={() => onOpen(item)} className="ch-go"><Play className="fill-current" />{t("ch.live.watch")}</Pill>}
          {!compact && <p className="ch-muted text-sm">{t(tv ? "ch.live.hintTv" : "ch.live.hintPtr")}</p>}
        </div>
      </div>
    </section>
  )
}
