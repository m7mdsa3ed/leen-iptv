import { memo, useEffect, useRef, type ReactNode } from "react"
import { ArrowLeft, Bookmark, BookmarkCheck, Info, Play, Star, Tv } from "lucide-react"
import { Logo } from "@/components/tv/ui"
import { liveRowMenu } from "@/components/tv/groups"
import { Pill, RoundButton } from "@/components/gtv"
import { cn } from "@/lib/utils"
import { fmt, useT } from "@/lib/i18n"
import { isTv, useMode } from "@/lib/device"
import { usePData } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import { useProgramme } from "@/player/programme"
import type { Item } from "@/lib/types"
import { useTitleActions } from "../home-data"
import { facts, useLayers } from "../common/stage"
import { SourceBadge } from "../common/source-ui"

/** Tile widths (px at the 20px TV root / 16px elsewhere; VGrid scales them): smaller than any other layout, so the wall shows more columns. */
export const TILE = { tv: 150, desktop: 118, mobile: 96 } as const
export const useTile = () => TILE[useMode()]
/** Card caption height for VGrid (one line of name + one mono line of meta, mosaic.css "Tiles"); rem-sized, so 20px-root TV needs more px. */
export const useCaption = () => (useMode() === "tv" ? 50 : 40)

/**
 * Focus / hover on a card ([data-card][data-id], set by every Card) reports its id after a settle, so a run of D-pad presses does not repaint
 * the pane per card passed. Delegated from the wall: memoised cards never re-render for it. The pinned card is marked with [data-pinned]
 * straight on the DOM (no re-render) so the wall shows which tile the pane describes.
 */
function usePin(onPin: (id: string) => void) {
  const mode = useMode()
  const cb = useRef(onPin)
  cb.current = onPin
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (mode === "mobile") return {}
  const pin = (target: EventTarget | null, ms: number) => {
    const el = (target as Element | null)?.closest?.("[data-card][data-id]")
    const id = el?.getAttribute("data-id")
    if (!el || !id) return
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      document.querySelectorAll("[data-pinned]").forEach((x) => x !== el && x.removeAttribute("data-pinned"))
      el.setAttribute("data-pinned", "")
      cb.current(id)
    }, ms)
  }
  return {
    onFocus: (e: React.FocusEvent) => pin(e.target, isTv ? 220 : 120),
    onMouseOver: mode === "desktop" ? (e: React.MouseEvent) => pin(e.target, 200) : undefined,
  }
}

/**
 * The Mosaic page frame: the wall (start side) and the pane (end side) that follows focus. The pane is a [data-nav-aside]: the end of a grid row is
 * a wall for Left/Right, except toward an aside, so Right from the last column reaches the pane's buttons. Those are stacked one per line
 * (mosaic.css "Split"), so Left from any of them goes back into the wall (an item with row mates could not leave its row).
 * Phones: no pane; a tap opens the title.
 */
export function Split({ onPin, pane, children, className }: { onPin: (id: string) => void; pane: ReactNode; children: ReactNode; className?: string }) {
  const t = useT()
  const mobile = useMode() === "mobile"
  const ev = usePin(onPin)
  return (
    <div className={cn("mo-split", className)} {...ev}>
      <div className="mo-wall">{children}</div>
      {!mobile && <aside data-nav-aside aria-label={t("mo.pane.label")} className="mo-pane">{pane}</aside>}
    </div>
  )
}

/** What the pane shows: a title (backdrop strip, facts, plot, Play / Details / Watchlist) or a channel (logo, on now / next, Watch). */
export function Pane({ item, queue }: { item?: Item; queue?: Item[] }) {
  const t = useT()
  if (!item) return <p className="mo-pane-empty">{t("mo.pane.empty")}</p>
  return item.kind === "live" ? <ChannelPane item={item} queue={queue} /> : <TitlePane item={item} />
}

function Strip({ item }: { item: Item }) {
  const layers = useLayers(item.backdrop, item.id)
  return (
    <div aria-hidden className="mo-strip">
      {item.backdrop
        ? layers.map((l, i) => <img key={l.k} src={l.src} alt="" decoding="async" className={cn("mo-strip-img", i > 0 && "m-fade")} />)
        : <Logo item={item} className="mo-strip-poster" />}
    </div>
  )
}

function TitlePane({ item }: { item: Item }) {
  const t = useT()
  const { watch, info, isFav, toggleFav } = useTitleActions()
  const { progress } = usePData()
  const p = progress[item.id]
  const resume = resumable(p) && !p.next
  const fav = isFav(item)
  const f = facts(item)
  const main = resume ? t("gtv.home.resume") : item.kind === "series" ? t("gtv.home.episodes") : t("common.play")
  return (
    <div className="mo-pane-in">
      <Strip item={item} />
      {/* keyed: the copy fades in per title; the buttons are NOT keyed, so a focused button keeps focus when the title changes */}
      <div key={item.id} className="m-fade mo-pane-body">
        <div className="mo-label-row"><span className="mo-label">{t(item.kind === "series" ? "mo.kind.series" : "mo.kind.movie")}</span><SourceBadge item={item} /></div>
        <h2 dir="auto" className="mo-pane-title">{item.name}</h2>
        {f.length > 0 && <ul dir="auto" className="mo-facts">{f.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        {resume && (
          <div className="mo-resume">
            <span dir="ltr" aria-hidden className="mo-track"><span style={{ width: `${(p.pos / p.dur) * 100}%` }} /></span>
            <span>{fmt.plural("gtv.minLeft", Math.max(1, Math.ceil((p.dur - p.pos) / 60)))}</span>
          </div>
        )}
        {item.plot ? <p dir="auto" className="mo-pane-plot">{item.plot}</p> : <p className="mo-pane-plot mo-muted">{t("mo.pane.noPlot")}</p>}
      </div>
      <div data-nav-group className="mo-actions">
        <Pill variant="primary" onClick={() => watch(item)} className="mo-btn"><Play className="fill-current" />{main}</Pill>
        <Pill onClick={() => info(item)} className="mo-btn"><Info />{t("mo.pane.details")}</Pill>
        <Pill aria-pressed={fav} onClick={() => toggleFav(item)} className="mo-btn">
          {fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}{t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")}
        </Pill>
      </div>
    </div>
  )
}

function ChannelPane({ item, queue }: { item: Item; queue?: Item[] }) {
  const t = useT()
  const { watch, isFav, toggleFav } = useTitleActions(queue)
  const { ready, current, next, pct } = useProgramme(item)
  const fav = isFav(item)
  const span = (a: number, b: number) => `${fmt.time(a)} - ${fmt.time(b)}`
  return (
    <div className="mo-pane-in">
      <div aria-hidden className="mo-strip mo-strip-logo"><Logo item={item} className="size-full object-contain p-[12%]" /></div>
      <div key={item.id} className="m-fade mo-pane-body">
        <div className="mo-label-row">
          <span className="mo-label">{item.num != null ? t("mo.live.channel", { n: fmt.digits(item.num) }) : t("mo.kind.live")}</span>
          <SourceBadge item={item} />
        </div>
        <h2 dir="auto" className="mo-pane-title">{item.name}</h2>
        {!ready ? (
          <div aria-hidden className="mt-4 space-y-3"><div className="skel h-3 w-20" /><div className="skel h-5 w-3/4" /><div className="skel h-3 w-1/3" /></div>
        ) : current ? (
          <dl className="mo-guide">
            <dt className="mo-label">{t("mo.live.onNow")}</dt>
            <dd>
              <span dir="auto" className="mo-guide-title">{current.title}</span>
              <span className="mo-guide-time"><bdi dir="ltr">{span(current.start, current.end)}</bdi><span dir="ltr" aria-hidden className="mo-track flex-1"><span style={{ width: `${pct}%` }} /></span></span>
              {current.plot && <span dir="auto" className="mo-pane-plot">{current.plot}</span>}
            </dd>
            {next && <>
              <dt className="mo-label">{t("mo.live.next")}</dt>
              <dd dir="auto" className="mo-guide-next"><bdi dir="ltr" className="mo-mono">{fmt.time(next.start)}</bdi> {next.title}</dd>
            </>}
          </dl>
        ) : <p className="mo-pane-plot mo-muted">{t("mo.live.noGuide")}</p>}
      </div>
      <div data-nav-group className="mo-actions">
        <Pill variant="primary" onClick={() => watch(item)} className="mo-btn"><Tv />{t("gtv.home.watchLive")}</Pill>
        <Pill aria-pressed={fav} onClick={() => toggleFav(item)} className="mo-btn">
          <Star className={fav ? "fill-current text-accent-blue" : undefined} />{t(fav ? "common.removeFav" : "common.addFav")}
        </Pill>
      </div>
    </div>
  )
}

/** A channel on the wall: its logo on a square plate, name + number under it. Same data attributes as Card, so focus / hover pins the pane. */
export const ChannelTile = memo(function ChannelTile({ item: i, fav, onOpen, onFav, mode }: { item: Item; fav: boolean; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string }) {
  return (
    <button type="button" data-nav data-card data-id={i.id} data-live="" onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} className="block w-full text-start">
      <span data-tilewrap className="relative block">
        <span data-tile className="mo-ch-art"><Logo item={i} w={160} className="size-full object-contain" /></span>
        {fav && <Star aria-hidden className="mo-ch-fav" />}
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0" />
      </span>
      <span className="card-info mo-cap">
        <span dir="auto" className="block truncate">{i.name}</span>
        <span className="mo-cap-sub">{i.num != null ? fmt.digits(i.num) : "\u00a0"}</span>
      </span>
    </button>
  )
})

/** Page head: a mono kicker, the title, a mono count; Back on pointer devices (sub pages). */
export function Head({ kicker, title, count, onBack, children }: { kicker?: string; title: string; count?: string; onBack?: () => void; children?: ReactNode }) {
  const t = useT()
  return (
    <div className="mo-head m-rise">
      {onBack && !isTv && <RoundButton label={t("common.back")} onClick={onBack} className="mo-sq mo-back"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <div className="min-w-0 flex-1">
        {kicker && <span className="mo-label">{kicker}</span>}
        <div className="mo-head-line">
          <h2 dir="auto" className="mo-title">{title}</h2>
          {count && <span className="mo-count">{count}</span>}
        </div>
      </div>
      {children}
    </div>
  )
}

/** A numbered section (Home, Detail, Person): "01  Title ......... count  [See all]", hairline above. */
export function Section({ n, title, count, onSeeAll, children, id }: { n: number; title: string; count?: string; onSeeAll?: () => void; children: ReactNode; id?: string }) {
  const t = useT()
  return (
    <section id={id} className="mo-sec" aria-label={title}>
      <div className="mo-sec-head">
        <span aria-hidden className="mo-sec-n">{fmt.digits(String(n).padStart(2, "0"))}</span>
        <h3 dir="auto" className="mo-sec-title">{title}</h3>
        {count && <span className="mo-count">{count}</span>}
        {onSeeAll && <button type="button" data-nav data-pill onClick={onSeeAll} aria-label={t("common.seeAll", { title })} className="mo-seeall">{t("mo.seeAll")}</button>}
      </div>
      {children}
    </section>
  )
}
