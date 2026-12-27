import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { create } from "zustand"
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, GalleryVertical, Info, LayoutGrid, Play, Tv } from "lucide-react"
import { Art, Pill, RoundButton } from "@/components/gtv"
import { Logo } from "@/components/tv/ui"
import { fmt, useT } from "@/lib/i18n"
import { KEY } from "@/lib/nav"
import { useMode } from "@/lib/device"
import { usePData } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import { wantMeta } from "@/lib/meta/queue"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/types"
import { facts, useLayers } from "../common/stage"

/* The Reel viewer (reel.css "Stage"): ONE title fills the screen. Rows of titles (Continue, Watchlist, Recently added, categories...) are walked
   with the D-pad: Left/Right = previous / next title in the row, Up/Down = previous / next row (Live swaps the axes: Up/Down zap, Left/Right =
   category). Focus never leaves the action bar while you walk: the page keeps a focused-title state and the stage's keydown handler takes the
   arrows before the spatial navigation (src/lib/nav.ts listens on window, React's root handler runs first). At the first row Up, and at the last
   row Down, are passed on, so the top bar and a page toolbar above the stage are still reached. Phones: vertical swipe = titles, horizontal = rows. */

export type ReelRow = { key: string; title: string; items: Item[]; seeAll?: () => void }
export type Dir = "next" | "prev" | "up" | "down"
export type Step = (d: 1 | -1) => boolean
const NONE: Item[] = []
const two = (n: number) => fmt.digits(String(n).padStart(2, "0"))

/** The focused title of a set of rows: remembers the title last shown in every row (coming back to a row lands where you left it) and keeps the
    title by id when the rows are rebuilt (metadata arriving, progress saved). Preloads ONLY the next title's backdrop. */
export function useReel(raw: ReelRow[], resetKey = "") {
  const rows = useMemo(() => raw.filter((x) => x.items.length), [raw])
  const [pos, setPos] = useState<{ row?: string; id?: string; i: number; dir?: Dir }>({ i: 0 })
  const mem = useRef(new Map<string, string>())
  const seen = useRef(resetKey)
  useEffect(() => {
    if (seen.current === resetKey) return
    seen.current = resetKey
    mem.current.clear()
    setPos({ i: 0 })
  }, [resetKey])
  const found = rows.findIndex((x) => x.key === pos.row)
  const r = found < 0 ? 0 : found
  const row = rows[r] as ReelRow | undefined
  const items = row?.items ?? NONE
  let i = pos.id ? items.findIndex((x) => x.id === pos.id) : -1
  if (i < 0) i = Math.min(pos.i, Math.max(0, items.length - 1))
  const item = items[i] as Item | undefined
  const nextRow = rows[r + 1] as ReelRow | undefined
  const next = (items[i + 1] ?? nextRow?.items[0]) as Item | undefined
  const at = (nr: number, ni: number, dir: Dir) => {
    const x = rows[nr], it = x.items[ni]
    if (it) mem.current.set(x.key, it.id)
    setPos({ row: x.key, id: it?.id, i: ni, dir })
  }
  const title: Step = (d) => {
    const ni = i + d
    if (!row || ni < 0 || ni >= items.length) return false
    at(r, ni, d > 0 ? "next" : "prev")
    return true
  }
  const step: Step = (d) => {
    const nr = r + d
    if (nr < 0 || nr >= rows.length) return false
    const id = mem.current.get(rows[nr].key)
    at(nr, Math.max(0, id ? rows[nr].items.findIndex((x) => x.id === id) : 0), d > 0 ? "down" : "up")
    return true
  }
  const jump = (nr: number) => {
    if (nr === r || !rows[nr]) return
    const id = mem.current.get(rows[nr].key)
    at(nr, Math.max(0, id ? rows[nr].items.findIndex((x) => x.id === id) : 0), nr > r ? "down" : "up")
  }
  useEffect(() => { if (item) wantMeta(item) }, [item])
  useEffect(() => {
    if (!next) return
    wantMeta(next)
    const src = next.kind === "live" ? undefined : next.backdrop ?? next.logo
    if (src) new Image().src = src
  }, [next])
  return { rows, r, row, i, items, item, next, nextIsRow: !items[i + 1] && !!nextRow, nextRow, dir: pos.dir, title, step, jump }
}
export type Reel = ReturnType<typeof useReel>

let last = 0
/** The stage's keydown: arrows (and Channel +/-) walk titles / rows; Info opens Details, Yellow toggles the watchlist. `vertical` = titles on Up/Down (Live). */
export function reelKeys(o: { title: Step; step: Step; vertical?: boolean; info?: () => void; fav?: () => void }) {
  return (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if ((e.target as HTMLElement).closest("input, textarea, [contenteditable=true], .rl-top, [data-modal]")) return // the toolbar over the stage and dialogs keep their keys
    const k = e.keyCode, rtl = document.documentElement.dir === "rtl"
    const h = k === KEY.left ? (rtl ? 1 : -1) : k === KEY.right ? (rtl ? -1 : 1) : 0 // geometric: in RTL the next title sits to the left
    const v = k === KEY.up ? -1 : k === KEY.down ? 1 : 0
    const ch = k === KEY.chUp ? -1 : k === KEY.chDown ? 1 : 0
    const swallow = () => { e.preventDefault(); e.stopPropagation() }
    if (h || v || ch) {
      const now = performance.now()
      if (e.repeat && now - last < 140) return swallow() // held key: one title per frame-ish, the art keeps up
      last = now
    }
    // Left/Right walk titles from every action (Details / Watchlist stay one press away: hold OK or Info, Yellow; pointer and Tab reach them directly)
    const titles = o.vertical ? v : h, rows = o.vertical ? h : v
    if (titles) { if (o.title(titles as 1 | -1) || !o.vertical) swallow() } // VOD: the end of a row is a wall; Live: Up past the first channel reaches the bar
    else if (rows) { if (o.step(rows as 1 | -1) || o.vertical) swallow() } // VOD: Up past the first row / Down past the last go on to the toolbar / bar
    else if (ch) { (o.vertical ? o.title : o.step)(ch as 1 | -1); swallow() }
    else if (k === KEY.info && o.info) { o.info(); swallow() }
    else if (k === KEY.yellow && o.fav) { o.fav(); swallow() }
  }
}

/** Phones: swipe up / down = next / previous title, swipe sideways = next / previous row (towards the reading end = next). */
export function useSwipe(o: { title: Step; step: Step }) {
  const p = useRef<{ x: number; y: number } | null>(null)
  return {
    // a swipe that starts on the toolbar (chips scroll sideways) or the action bar is theirs
    onTouchStart: (e: React.TouchEvent) => { const t0 = e.touches[0]; p.current = e.touches.length === 1 && !(e.target as HTMLElement).closest(".rl-top, .rl-actions, [data-modal]") ? { x: t0.clientX, y: t0.clientY } : null },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = p.current
      p.current = null
      if (!s) return
      const t0 = e.changedTouches[0], dx = t0.clientX - s.x, dy = t0.clientY - s.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 48) return
      if (Math.abs(dy) > Math.abs(dx)) o.title(dy < 0 ? 1 : -1)
      else o.step((dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1)
    },
  }
}

export type Acts = { watch: (i: Item) => void; info: (i: Item) => void; isFav: (i: Item) => boolean; toggleFav: (i: Item) => void }

/** The art behind the stage: the backdrop full bleed (cross-faded), else the poster as a dim wash; a channel gets its logo. */
export function StageArt({ item }: { item: Item }) {
  const live = item.kind === "live"
  const src = live ? undefined : item.backdrop ?? item.logo
  const layers = useLayers(src, `${item.id}|${item.backdrop ? 0 : 1}`)
  return (
    <div aria-hidden className="rl-art">
      {layers.map((l, n) => <img key={l.k} src={l.src} alt="" decoding="async" data-poster={l.k.endsWith("|1") ? "" : undefined} className={cn("rl-art-img", n > 0 && "m-fade")} />)}
      <span className="rl-art-scrim" />
    </div>
  )
}

/** "◀ ▶ titles · ▲ ▼ rows" (TV / keyboard). Live: the axes are swapped. */
export function Hints({ live, info }: { live?: boolean; info?: boolean }) {
  const t = useT()
  const mode = useMode()
  if (mode === "mobile") return null
  return (
    <p aria-hidden className="rl-hints">
      <span><kbd dir="ltr">◀ ▶</kbd>{t(live ? "rl.hint.cats" : "rl.hint.titles")}</span>
      <span><kbd dir="ltr">▲ ▼</kbd>{t(live ? "rl.hint.zap" : "rl.hint.rows")}</span>
      {info && mode === "tv" && <span><kbd>OK</kbd>{t("rl.hint.hold")}</span>}
      {mode === "tv" && <span><kbd className="rl-kbd-yellow" />{t(live ? "rl.hint.favLive" : "rl.hint.fav")}</span>}
    </p>
  )
}

/** The rows as sprocket holes down the end edge: the current one is lit and named. Pointer: a hole jumps to its row. */
function Ladder({ reel }: { reel: Reel }) {
  const t = useT()
  const { rows, r } = reel
  if (rows.length < 2) return null
  const from = Math.max(0, Math.min(r - 3, rows.length - 7)), shown = rows.slice(from, from + 7)
  return (
    <nav aria-label={t("rl.reel.rows")} className="rl-ladder">
      {shown.map((x, n) => {
        const on = from + n === r
        return (
          <button key={x.key} type="button" tabIndex={-1} aria-current={on ? "true" : undefined} aria-label={x.title} onClick={() => reel.jump(from + n)} className="rl-hole">
            {on && <span dir="auto" className="rl-hole-name">{x.title}</span>}
          </button>
        )
      })}
    </nav>
  )
}

/** The next title, peeking in at the bottom end edge (the first of the next row once this row ends). Pointer / tap moves on. */
function Peek({ reel }: { reel: Reel }) {
  const t = useT()
  const n = reel.next
  if (!n) return null
  return (
    <button type="button" tabIndex={-1} onClick={() => (reel.nextIsRow ? reel.step(1) : reel.title(1))} className="rl-peek" aria-label={`${t(reel.nextIsRow ? "rl.reel.nextRow" : "rl.reel.next")}: ${n.name}`}>
      <span className="rl-peek-art"><Art item={n} variant="wide" className="rounded-[inherit]" /></span>
      <span className="min-w-0 flex-1">
        <span className="rl-label">{reel.nextIsRow ? `${t("rl.reel.nextRow")} · ${reel.nextRow?.title ?? ""}` : t("rl.reel.next")}</span>
        <span dir="auto" className="rl-peek-name">{n.name}</span>
      </span>
    </button>
  )
}

/** Time left of a started title (a progress bar + "N min left"). */
function Resume({ item }: { item: Item }) {
  const p = usePData().progress[item.id]
  if (!resumable(p) || p.next) return null
  return (
    <div className="rl-resume">
      <span dir="ltr" aria-hidden className="rl-track"><span style={{ width: `${(p.pos / p.dur) * 100}%` }} /></span>
      {fmt.plural("gtv.minLeft", Math.max(1, Math.ceil((p.dur - p.pos) / 60)))}
    </div>
  )
}

/**
 * One title at a time over a set of rows: full-bleed art, the row and position, big title, facts, plot, and the action bar (Play / Details /
 * Watchlist, always shown; Play takes first focus). `top` = a page toolbar laid over the top of the stage (Browse filters, the view toggle).
 */
export function Stage({ reel, acts, label, top, kicker }: { reel: Reel; acts: Acts; label: string; top?: ReactNode; kicker?: (i: Item) => string | undefined }) {
  const t = useT()
  const mode = useMode()
  const progress = usePData().progress
  const { item, row, i, items, dir } = reel
  const swipe = useSwipe(reel)
  if (!item || !row) return null
  const live = item.kind === "live"
  const p = progress[item.id]
  const resume = resumable(p) && !p.next
  const fav = acts.isFav(item)
  const f = facts(item)
  const posterOnly = !live && !item.backdrop && !!item.logo
  const main = live ? t("gtv.home.watchLive") : resume ? t("gtv.home.resume") : item.kind === "series" ? t("gtv.home.episodes") : t("common.play")
  const onKey = reelKeys({ title: reel.title, step: reel.step, info: live ? undefined : () => acts.info(item), fav: () => acts.toggleFav(item) })
  return (
    <section aria-roledescription={t("rl.reel.role")} aria-label={label} onKeyDown={onKey} {...(mode === "mobile" ? swipe : {})} className="rl-stage under-top under-bleed under-bottom -ms-[var(--gs)] -me-[var(--gx)]">
      <StageArt item={item} />
      {top && <div className="rl-top">{top}</div>}
      {posterOnly && <div key={`p${item.id}`} aria-hidden className="rl-frame m-fade"><Art item={item} variant="poster" className="rounded-[inherit]" /></div>}
      <div className="rl-body">
        <div aria-live="polite" className="rl-copy-wrap">
          <div key={item.id} className={cn("rl-copy", dir && `rl-in-${dir}`)}>
            <div className="rl-eyebrow">
              <span dir="auto" className="truncate">{kicker?.(item) ?? row.title}</span>
              {items.length > 1 && (
                <span className="rl-count">
                  {mode === "desktop" && <button type="button" tabIndex={-1} aria-label={t("rl.reel.prev")} disabled={i === 0} onClick={() => reel.title(-1)} className="rl-step"><ChevronLeft className="rtl-flip" /></button>}
                  <span dir="ltr"><b>{two(i + 1)}</b>/{two(items.length)}</span>
                  {mode === "desktop" && <button type="button" tabIndex={-1} aria-label={t("rl.reel.next")} disabled={i >= items.length - 1} onClick={() => reel.title(1)} className="rl-step"><ChevronRight className="rtl-flip" /></button>}
                </span>
              )}
            </div>
            {live && <div className="rl-logo"><Logo item={item} className="size-full object-contain p-[12%]" /></div>}
            <h2 dir="auto" className="rl-title">{item.name}</h2>
            {f.length > 0 && <div dir="auto" className="rl-facts">{f.map((x, n) => <span key={n} className="rl-fact">{x}</span>)}</div>}
            <Resume item={item} />
            {item.plot && <p dir="auto" className="rl-plot">{item.plot}</p>}
          </div>
        </div>
        {/* NOT keyed: the focused button keeps focus while the titles change under it */}
        <div data-nav-group className="rl-actions">
          <Pill variant="primary" data-autofocus="" data-hold={live ? undefined : ""} onContextMenu={live ? undefined : (e) => { e.preventDefault(); acts.info(item) }} onClick={() => acts.watch(item)} className="rl-play">{live ? <Tv /> : <Play className="fill-current" />}{main}</Pill>
          {!live && <Pill onClick={() => acts.info(item)} className="rl-ghost"><Info />{t("rl.reel.details")}</Pill>}
          <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} title={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} aria-pressed={fav} active={fav} onClick={() => acts.toggleFav(item)} className="rl-round">
            {fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}
          </RoundButton>
        </div>
        <Hints info={!live} />
      </div>
      <Ladder reel={reel} />
      <Peek reel={reel} />
    </section>
  )
}

/** The stage before the catalog is in. */
export function StageSkel() {
  return (
    <div aria-hidden className="rl-stage under-top under-bleed under-bottom -ms-[var(--gs)] -me-[var(--gx)]">
      <div className="rl-body">
        <div className="flex flex-col gap-4">
          <div className="skel h-3 w-32" />
          <div className="skel h-16 w-[min(80%,36rem)]" />
          <div className="flex gap-2"><div className="skel h-6 w-14" /><div className="skel h-6 w-16" /><div className="skel h-6 w-24" /></div>
          <div className="skel h-4 w-[min(90%,34rem)]" />
          <div className="mt-2 flex gap-3"><div className="skel h-12 w-40 rounded-full" /><div className="skel h-12 w-36 rounded-full" /></div>
        </div>
      </div>
    </div>
  )
}

/** Reel or grid for Browse / Category / Genre (session memory, every page shares it). */
export const useReelView = create<{ v: "reel" | "grid" }>(() => ({ v: "reel" }))

export function ViewToggle() {
  const t = useT()
  const v = useReelView((s) => s.v)
  return (
    <div role="group" aria-label={t("rl.view.label")} data-nav-group className="rl-seg">
      <button type="button" data-nav data-pill aria-pressed={v === "reel"} title={t("rl.view.reel")} onClick={() => useReelView.setState({ v: "reel" })} className="rl-seg-btn"><GalleryVertical aria-hidden /><span className="rl-seg-label">{t("rl.view.reel")}</span></button>
      <button type="button" data-nav data-pill aria-pressed={v === "grid"} title={t("rl.view.grid")} onClick={() => useReelView.setState({ v: "grid" })} className="rl-seg-btn"><LayoutGrid aria-hidden /><span className="rl-seg-label">{t("rl.view.grid")}</span></button>
    </div>
  )
}

/** A page head inside a toolbar / grid head: eyebrow over a display title, a count beside it. */
export function Head({ eyebrow, title, count, children }: { eyebrow?: string; title: string; count?: string; children?: ReactNode }) {
  return (
    <div className="rl-head">
      <div className="min-w-0">
        {eyebrow && <span className="rl-label">{eyebrow}</span>}
        <h2 dir="auto" className="rl-head-title">{title}</h2>
      </div>
      {count && <span className="rl-head-count">{count}</span>}
      {children}
    </div>
  )
}
