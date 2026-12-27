import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { observeElementRect, useVirtualizer } from "@tanstack/react-virtual"
import { create } from "zustand"
import { ArrowUpRight, History, List, ListPlus, Lock, Star } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { isTv, useMode } from "@/lib/device"
import { imageUrl } from "@/lib/net"
import { focusFirst, useRoute } from "@/lib/nav"
import { Glide } from "./glide"
import { catNavOf, useApp, useLists, useProfile } from "@/lib/store"
import { dots } from "@/lib/art"
import { tmdbAt } from "@/lib/art-pure"
import { openListModal } from "./lists"
import { GRID_K } from "@/lib/cards"
import { Card, Pill, SkelBar, SkelGrid, SkelRail } from "@/components/gtv"
import { useLayoutDef } from "@/layouts"
import { useCatalog, useLoadMsg } from "@/lib/catalog"
import { fmt, useT, type TFn } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { tileName } from "@/lib/logos-pure"
import { useBadges } from "@/lib/sources"
import { Leaves } from "@/components/tv/leaves"

/* ---------- PIN gate ---------- */
export const usePinAsk = create<{ ask: null | { pin: string; resolve: (ok: boolean) => void } }>(() => ({ ask: null }))
export const askPin = (pin: string) => new Promise<boolean>((resolve) => usePinAsk.setState({ ask: { pin, resolve } }))

export function PinModal() {
  const t = useT()
  const ask = usePinAsk((s) => s.ask)
  const [v, setV] = useState("")
  const [bad, setBad] = useState(false)
  const done = (ok: boolean) => (ask?.resolve(ok), usePinAsk.setState({ ask: null }), setV(""))
  const press = (d: string) => {
    if (!ask) return
    const n = (v + d).slice(0, 4)
    setBad(false)
    if (n.length < 4) return setV(n)
    if (n === ask.pin) done(true)
    else (setV(""), setBad(true))
  }
  // every prompt starts clean (Back resolves the store without going through done()) with focus on the pad; only a NEW prompt moves focus, not each digit
  useEffect(() => { setV(""); setBad(false); if (ask) requestAnimationFrame(focusFirst) }, [ask])
  useEffect(() => {
    if (!ask) return
    const k = (e: KeyboardEvent) => /^[0-9]$/.test(e.key) && press(e.key)
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  })
  if (!ask) return null
  return (
    <div data-modal className="m-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
      <Leaves />
      <div data-dialog className="m-pop my-auto w-full max-w-[26rem] rounded-[28px] bg-surface p-6 text-center shadow-2xl sm:p-8">
        <Lock className="mx-auto mb-3 size-8" />
        <div className="text-2xl font-semibold">{t("nav.pin.title")}</div>
        <div className={cn("my-5 h-8 text-3xl tracking-[0.6em]", bad && "text-destructive")}>{bad ? t("nav.pin.wrong") : "•".repeat(v.length) || " "}</div>
        <div dir="ltr" className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <Pill key={d} className="h-14 text-2xl" onClick={() => press(d)}>{d}</Pill>
          ))}
          <Pill variant="ghost" className="h-14 px-2" onClick={() => done(false)}>{t("common.cancel")}</Pill>
          <Pill className="h-14 text-2xl" onClick={() => press("0")}>0</Pill>
          <Pill variant="ghost" className="h-14 px-2" onClick={() => setV(v.slice(0, -1))}>{t("common.del")}</Pill>
        </div>
      </div>
    </div>
  )
}

/* ---------- primitives ---------- */
export function TvButton({ className, ...p }: React.ComponentProps<typeof Button>) {
  return <Button data-nav data-pill {...p} className={cn("h-12 min-h-11 rounded-full px-6 text-base font-medium", className)} />
}

/** Display name of a group chip: the FAV / ALL pseudo groups are localised, real categories are shown as-is. (FAV/ALL live in groups.tsx; literals here avoid an import cycle.) */
export const groupLabel = (g: string, t: TFn) => (g === "Continue watching" ? t("common.continueWatching") : g === "Favorites" ? t("common.favorites") : g === "All" ? t("common.all") : g === "Other" ? t("common.other") : g)

/** Category lists can be shown as a second side rail (Settings > Navigation > Categories = Sidebar; not on phones): a column right after the main rail, built
 *  like it. Collapsed it is a strip of icons / initials and the page keeps clear of only that (`data-cats` on the page content); it opens over the page
 *  with the names and counts while D-pad / keyboard focus or a mouse is inside it, and on a first visit. Once focus, a press or the wheel goes to the page
 *  it folds back. D-pad: it is a [data-nav-rail] (nav.ts), so Up/Down stay in it and Left goes on to the main rail.
 *  Toggles `data-open` on the element directly: no re-render of a long category list per focus move. Look: "Categories as a second side rail" in index.css. */
export function useCatSide() {
  const ref = useRef<HTMLDivElement>(null)
  const mode = useMode()
  const side = useApp((s) => catNavOf(s.settings) === "sidebar") && mode !== "mobile"
  useEffect(() => {
    const el = ref.current, m = el?.closest<HTMLElement>("[data-page-content]")
    if (!side || !el || !m) return
    m.setAttribute("data-cats", "")
    const show = (on: boolean) => el.toggleAttribute("data-open", on)
    show(true)
    const inside = (e: Event) => el.contains(e.target as Node)
    const focus = (e: FocusEvent) => show(inside(e))
    const away = (e: Event) => { if (!inside(e)) show(false) }
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") show(true) }
    // TV: the Magic Remote focuses what it points at, so focus decides; desktop: only keyboard focus holds it open after the mouse leaves
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse" && !(isTv ? el.contains(document.activeElement) : el.querySelector(":focus-visible"))) show(false) }
    document.addEventListener("focusin", focus)
    document.addEventListener("pointerdown", away, true)
    m.addEventListener("wheel", away, { passive: true })
    el.addEventListener("pointerenter", enter)
    el.addEventListener("pointerleave", leave)
    return () => {
      document.removeEventListener("focusin", focus); document.removeEventListener("pointerdown", away, true); m.removeEventListener("wheel", away)
      el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave)
      m.removeAttribute("data-cats"); el.removeAttribute("data-open")
    }
  }, [side])
  return { ref, side }
}

/** First letter of a category for the collapsed sidebar (prefix punctuation such as "| " skipped). */
export const catIni = (s: string) => Array.from(s.replace(/^[^\p{L}\p{N}]+/u, ""))[0]?.toUpperCase() ?? "\u2022"

/** Title count at the end of a category pill; CSS shows it only in the sidebar (.cat-count). */
export const CatCount = ({ n }: { n?: number }) => (n == null ? null : <span className="cat-count ms-auto shrink-0 ps-2 text-sm tabular-nums text-muted-foreground">{fmt.number(n)}</span>)

/** `opens` = pills that open a page of their own instead of filtering in place (genres): drawn with an arrow and not a toggle (no aria-pressed).
 *  `auto` = the active pill is the page's first focus (data-autofocus), also when the page mounted before its data. */
export const Chips = memo(function Chips({ items, active, onPick, locked, onKey, onCtx, cat, liveLists, count, opens, auto }: { count?: (g: string) => number | undefined; cat?: boolean; items: string[]; active: string; onPick: (g: string) => void; locked?: (g: string) => boolean; onKey?: (e: React.KeyboardEvent, g: string) => void; onCtx?: (e: React.MouseEvent, g: string) => void; liveLists?: boolean; opens?: (g: string) => boolean; auto?: boolean }) {
  const t = useT()
  const lists = useLists()
  const listNames = useMemo(() => new Set(lists.map((l) => l.name)), [lists])
  const { ref, side } = useCatSide() // the category list as a second side rail (Settings > Navigation): beside the page, not a row in it
  const row = (
    <div data-nav-group="memory" className="rail !mb-0 !gap-3 !pb-2">
      {items.map((g) => (
        <button
          key={g}
          data-nav
          data-pill
          aria-pressed={opens?.(g) ? undefined : g === active}
          data-autofocus={auto && g === active ? "" : undefined}
          onClick={() => onPick(g)}
          onKeyDown={onKey && ((e) => onKey(e, g))}
          onContextMenu={onCtx && ((e) => onCtx(e, g))}
          className={cn("flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-5 py-2 text-base", g === active ? "bg-accent-blue-container text-foreground" : "bg-surface-2 text-foreground/80")}
        >
          {g === "Continue watching" && <History className="size-4" />}
          {g === "Favorites" && <Star className="size-4" />}
          {listNames.has(g) && <List className="size-4" />}
          {g !== "Continue watching" && g !== "Favorites" && !listNames.has(g) && <span aria-hidden className="cat-ini">{catIni(groupLabel(g, t))}</span>}
          {locked?.(g) && <Lock className="cat-lock size-4" />}
          <bdi>{groupLabel(g, t)}</bdi>
          {opens?.(g) && <ArrowUpRight aria-hidden className="rtl-flip size-4 shrink-0 opacity-60" />}
          {count && <CatCount n={count(g)} />}
        </button>
      ))}
      {liveLists && (
        <button data-nav data-pill onClick={() => openListModal()} className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-surface-2 px-5 py-2 text-base text-foreground/80">
          <ListPlus className="size-4" /><bdi>{t("nav.lists.new")}</bdi>
        </button>
      )}
    </div>
  )
  return cat ? <div ref={ref} data-nav-rail={side ? "" : undefined} data-nav-aside={side ? "" : undefined} role={side ? "navigation" : undefined} aria-label={side ? t("gtv.filters.categories") : undefined} className="cat-side no-scrollbar">{row}</div> : row
})

/** TMDB posters at tile size: panels often link the `original` (about 2000x3000) and metadata uses w500; a TV decodes every one of them on its slow CPU.
    `w` = the width the tile is painted at in layout pixels; it gets the dots the screen has for it: TMDB the matching size, anything else resized by our own proxy when it is available. */
const tileSize = (u?: string, w?: number) => {
  if (!u) return u
  const px = w && Math.round(w * dots())
  if (u.includes("/t/p/")) return tmdbAt(u, px || 500)
  return px ? imageUrl(u, px) : u
}

/** 200px margin: a tile starts loading shortly before it scrolls in, so it is never seen empty, but a rail 3 screens down costs nothing. */
const LAZY_ROOT = { rootMargin: "200px" }
/** One observer for every tile (a Home paints 150+ cards, and one IntersectionObserver each costs the TV a lot on mount): the element
 *  carries its callback as `data-lazy`, the observer fires it once when the tile comes near the viewport, then stops watching it. */
type LazyCb = () => void
const lazyCbs = new WeakMap<Element, LazyCb>()
let lazyIO: IntersectionObserver | null = null
const lazyFor = () => lazyIO ??= new IntersectionObserver((es) => {
  for (const e of es) { if (!e.isIntersecting) continue; const cb = lazyCbs.get(e.target); if (cb) { lazyCbs.delete(e.target); lazyIO!.unobserve(e.target); cb() } }
}, LAZY_ROOT)
function watchLazy(el: Element, cb: LazyCb) {
  if (typeof IntersectionObserver === "undefined") return cb(), () => {} // Chromium 94 has it; a host without it just loads eagerly
  lazyCbs.set(el, cb)
  const io = lazyFor()
  io.observe(el)
  return () => { lazyCbs.delete(el); io.unobserve(el) }
}

/** Channel logo / poster: `logo`, then `logoAlt` when that link is dead, then a name tile.
    The <img> is always rendered (it holds the frame the caller sized), but it gets no `src` until it is near the viewport: an <img>
    without src requests nothing, and the observer watches the image itself, so it must keep its box - never wrap it in `display: contents`. */
export function Logo({ item, className, w }: { item: Item; className?: string; w?: number }) {
  const [n, setN] = useState(0)
  const [seen, setSeen] = useState(false)
  const box = useRef<HTMLImageElement>(null)
  useEffect(() => { setN(0) }, [item.logo, item.logoAlt])
  // a card asks for a card-sized copy through the local proxy (server/image.mjs); the full-size link stays as the fallback
  const src = [tileSize(item.logo, w), item.logo, item.logoAlt].filter((u, i, a) => u && a.indexOf(u) === i)[n]
  useEffect(() => {
    const el = box.current
    if (seen || !el) return
    return watchLazy(el, () => setSeen(true))
  }, [seen, src]) // src: the <img> is keyed by src, so a fallback link mounts a new element to watch
  if (!src) return <NameTile item={item} className={className} />
  return <img ref={box} key={src} src={seen ? src : undefined} alt="" loading="lazy" decoding="async" onError={() => setN(n + 1)} className={cn("object-contain", className)} />
}

const hue = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) % 360 }

/** No logo: the cleaned name as a wordmark on a colour of its brand (every beIN channel the same), the channel number large. SVG text scales with any tile size. */
function NameTile({ item, className }: { item: Item; className?: string }) {
  const { title, num, brand } = tileName(item.name)
  const h = hue(brand)
  const live = item.kind === "live"
  const W = live ? 160 : 100, H = live ? 90 : 150
  // two lines at most, split near the middle word boundary
  const words = title.split(" ")
  let lines = [title]
  if (title.length > (live ? 12 : 9) && words.length > 1) {
    let best = 1
    for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(" ").length * 2 - title.length) < Math.abs(words.slice(0, best).join(" ").length * 2 - title.length)) best = i
    lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")]
  }
  const longest = Math.max(...lines.map((l) => l.length))
  const f = Math.min(live ? 26 : 20, (W - 20) / (longest * 0.6)) // ~0.6em per glyph
  const block = lines.length * f * 1.1 + (num ? f * 1.4 : 0)
  const top = (H - block) / 2 + f * 0.9
  return (
    <div className={cn("overflow-hidden", className)} style={{ background: `linear-gradient(135deg, hsl(${h} 50% 34%), hsl(${(h + 35) % 360} 55% 16%))` }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="size-full" aria-hidden fill="#fff" fontWeight={700} textAnchor="middle">
        {lines.map((l, i) => <text key={i} x={W / 2} y={top + i * f * 1.1} fontSize={f}>{l}</text>)}
        {num && <text x={W / 2} y={top + lines.length * f * 1.1 + f * 0.95} fontSize={Math.min(f * 1.6, 34)} fillOpacity={0.9}>{num}</text>}
      </svg>
    </div>
  )
}

export const Poster = ({ item, pct, onOpen, onFocus }: { item: Item; pct?: number; onOpen: (i: Item) => void; onFocus?: () => void }) => (
  <Card fluid item={item} pct={pct} onOpen={onOpen} onFocus={onFocus} />
)

/** Card flags computed once per page (one Set each) and passed to every Card, so tiles skip their own store selectors. */
export function useCardFlags() {
  const favs = useApp((s) => (s.profileId && s.data[s.profileId]?.favs) || NO_IDS)
  const p = useProfile()
  const badge = useBadges()
  return useMemo(() => {
    const f = new Set(favs), l = new Set(p?.pin ? p.locked : NO_IDS)
    return { badge, fav: (i: Item) => f.has(i.id), locked: (i: Item) => l.has(`${i.kind}|${i.group}`) }
  }, [favs, p, badge])
}
const NO_IDS: string[] = []

export function useLocked(item: Item) {
  const p = useProfile()
  return !!p?.pin && p.locked.includes(`${item.kind}|${item.group}`)
}

/** Open an item, asking for the PIN first if its category is locked. */
export function useOpen() {
  const go = useRoute((s) => s.go)
  const p = useProfile()
  return async (item: Item, queue?: Item[]) => {
    if (p?.pin && p.locked.includes(`${item.kind}|${item.group}`) && !(await askPin(p.pin))) return
    // the zapping list must contain the channel, otherwise indexOf is -1 and the player would start the first channel of the list
    const q = queue?.includes(item) ? queue : [item]
    if (item.kind === "live") go("player", { queue: q, index: q.indexOf(item) })
    else go("detail", { id: item.id })
  }
}

/* ---------- virtualised layouts ---------- */
/** A stacked page is display:none and reports a 0x0 scroller. Keep the last real size instead, so its rows (and the card Back returns focus to) stay mounted. */
const keepSize: typeof observeElementRect = (inst, cb) => observeElementRect(inst, (r) => { if (r.height > 0 && r.width > 0) cb(r) })

/** TV text scale (Settings > Navigation). Pixel-sized layouts authored for the 20px base multiply by this. */
export const useK = () => useApp((s) => (isTv ? s.settings.tvScale : 1))

/** `head` scrolls with the grid (above the first row); `className` extends the scroller (e.g. under the mobile top bar).
 *  `resetKey` = which list this is: a new one scrolls the grid back to its first row (a category picked from deep in the grid). `busy` = the next list is on its way: rows dim. */
export function VGrid<T>({ items, cols, minW, ratio = 1.5, label = 64, render, head, className, resetKey, busy }: { items: T[]; cols?: number; minW?: number; ratio?: number; label?: number; render: (t: T) => ReactNode; head?: ReactNode; className?: string; resetKey?: string; busy?: boolean }) {
  const mode = useMode()
  minW ??= mode === "tv" ? 190 : mode === "mobile" ? 110 : 170
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(1500)
  useLayoutEffect(() => {
    const el = ref.current!
    const f = () => {
      if (!el.clientWidth) return // hidden (stacked page): keep the columns it had
      const cs = getComputedStyle(el)
      setW(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) || 1500) // inner width, minus the --gx padding
    }
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const k = useK()
  const ck = GRID_K[useApp((s) => s.settings.gridSize ?? s.settings.cardSize) ?? "normal"] // grids: their own size (filter bar / Settings), else the card size
  const gap = isTv ? 24 * k : mode === "mobile" ? 12 : 16
  const c = cols ?? Math.max(1, Math.floor((w + gap) / (minW * ck + gap)))
  const rowH = Math.round(((w - gap * (c - 1)) / c) * ratio + label * k) + gap
  const rows = Math.ceil(items.length / c)
  const headRef = useRef<HTMLDivElement>(null)
  const [hh, setHh] = useState(0)
  useLayoutEffect(() => {
    const el = headRef.current
    if (!el) return setHh(0)
    const f = () => setHh(el.offsetHeight)
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [!!head]) // eslint-disable-line react-hooks/exhaustive-deps
  const v = useVirtualizer({ count: rows, getScrollElement: () => ref.current, estimateSize: () => rowH, overscan: isTv ? 1 : 3, scrollMargin: hh, observeElementRect: keepSize, useFlushSync: false })
  useEffect(() => v.measure(), [rowH, v])
  const firstKey = useRef(resetKey)
  useEffect(() => {
    const el = ref.current
    if (firstKey.current === resetKey || !el) return
    firstKey.current = resetKey
    if (el.scrollTop > hh) el.scrollTop = hh // the head (chips, filters) keeps its place when it is on screen; only a grid scrolled past it goes back up
  }, [resetKey, hh])
  return (
    <div ref={ref} data-vscroll className={cn("under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-6 pt-4", className)}>
      {head && <div ref={headRef}>{head}</div>}
      <div aria-busy={busy || undefined} className={cn("transition-opacity duration-[var(--dur)]", busy && "opacity-40")} style={{ height: v.getTotalSize(), position: "relative" }}>
        {v.getVirtualItems().map((r) => (
          <div key={r.key} className="absolute inset-x-0 grid" style={{ top: r.start - hh, gap, gridTemplateColumns: `repeat(${c}, minmax(0, 1fr))` }}>
            {items.slice(r.index * c, r.index * c + c).map(render)}
          </div>
        ))}
      </div>
    </div>
  )
}

export function VList<T>({ items, rowH: baseH, render, head, className, glide }: { items: T[]; rowH: number; render: (t: T, i: number) => ReactNode; head?: ReactNode; className?: string; glide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const rowH = baseH * useK()
  const headRef = useRef<HTMLDivElement>(null)
  const [hh, setHh] = useState(0)
  useLayoutEffect(() => {
    const el = headRef.current
    if (!el) return setHh(0)
    const f = () => setHh(el.offsetHeight)
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [!!head]) // eslint-disable-line react-hooks/exhaustive-deps
  const v = useVirtualizer({ count: items.length, getScrollElement: () => ref.current, estimateSize: () => rowH, overscan: 8, scrollMargin: hh, observeElementRect: keepSize, useFlushSync: false })
  useEffect(() => v.measure(), [rowH, v])
  return (
    <div ref={ref} data-vscroll className={cn("under-bottom h-full overflow-y-auto", className)}>
      {head && <div ref={headRef}>{head}</div>}
      <div style={{ height: v.getTotalSize(), position: "relative" }}>
        {glide && <Glide mark="side" />}
        {v.getVirtualItems().map((r) => (
          <div key={r.key} className="absolute inset-x-0 px-5" style={{ top: r.start - hh, height: rowH }}>
            {render(items[r.index], r.index)}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- shell ---------- */
export function Clock() {
  const [now, setNow] = useState(new Date())
  useT() // re-render on language switch
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(i) }, [])
  return <>{fmt.time(now)}</>
}

/** Delegates to the active layout (src/layouts). */
export function Shell(p: { page: string; title?: string; children: ReactNode; sub?: boolean }) {
  const L = useLayoutDef().Shell
  return <L {...p} />
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center text-xl text-muted-foreground">{children}</div>
)

/** Wait a frame or two for lists to render, then focus the first target. */
export const focusFirstSoon = () => { requestAnimationFrame(() => requestAnimationFrame(focusFirst)) }

/** What is loading, with a pulsing dot (opacity only: cheap on a TV). */
function LoadLine({ msg }: { msg: string }) {
  const t = useT()
  return (
    <div className="mb-1 flex min-h-11 items-center gap-3 text-base text-muted-foreground">
      <span aria-hidden className="load-dot" />
      <span dir="auto" className="truncate">{msg ? `${msg}...` : t("common.loading")}</span>
    </div>
  )
}

/** The footprint of a Browse page while its titles load: the category pills, the filter dock, then poster tiles sized like VGrid's (same min width, grid size and gap). */
function SkelPosters({ bar, minW, line }: { bar?: boolean; minW?: number; line: ReactNode }) {
  const mode = useMode()
  const k = useK()
  const ck = GRID_K[useApp((s) => s.settings.gridSize ?? s.settings.cardSize) ?? "normal"]
  const w = (minW ?? (mode === "tv" ? 270 : mode === "mobile" ? 105 : 190)) * ck * (isTv ? k : 1)
  return (
    <>
      {bar && (
        <div aria-hidden className="pb-3">
          <div className="flex gap-3 overflow-hidden pb-2">{[4.5, 7, 6, 8.5, 5.5, 7.5, 6.5, 9, 6].map((r, i) => <div key={i} className="skel h-11 shrink-0 rounded-full" style={{ width: `${r}rem` }} />)}</div>
          <div className="flex items-center gap-2 rounded-[28px] border border-[var(--fg-10)] bg-surface p-2">
            <div className="skel h-12 min-w-0 max-w-[28rem] flex-1 rounded-full" />
            <div className="skel h-12 w-32 shrink-0 rounded-[20px] max-md:hidden" />
            <div className="skel h-12 w-28 shrink-0 rounded-[20px]" />
          </div>
        </div>
      )}
      {line}
      <div aria-hidden className="grid pt-2" style={{ gap: isTv ? 24 * k : mode === "mobile" ? 12 : 16, gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(w)}px, 1fr))` }}>
        {Array.from({ length: 24 }, (_, i) => <div key={i}><div className="skel aspect-[2/3] rounded-2xl" /><SkelBar className="mx-1 mt-3 w-3/4" /></div>)}
      </div>
    </>
  )
}

/** Catalog not ready (or this page's kind is still on its way): show progress, or the reason it failed with a retry.
 *  shape: rails (Home), grid (channels), posters (a VOD grid; `bar` adds the Browse pills + filter dock, `minW` = the page's VGrid minW). */
export function Pending({ shape = "rails", bar, minW }: { shape?: "rails" | "grid" | "posters"; bar?: boolean; minW?: number }) {
  const status = useCatalog((s) => s.status)
  const msg = useLoadMsg()
  const t = useT()
  if (status !== "error")
    return (
      // posters: under the bars like the VGrid it stands in for, the status line where the grid's count line goes, so nothing jumps when the titles land
      <div role="status" aria-busy className={cn("h-full overflow-hidden", shape === "posters" ? "under-top" : "pt-2")}>
        {shape === "posters" && <SkelPosters bar={bar} minW={minW} line={<LoadLine msg={msg} />} />}
        {shape !== "posters" && <LoadLine msg={msg} />}
        {shape === "grid" ? <SkelGrid variant="wide" /> : shape === "rails" ? <><SkelRail variant="wide" /><SkelRail /><SkelRail /></> : null}
      </div>
    )
  return (
    <Empty>
      <div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center">
        <div className="text-destructive">{msg}</div>
        <Pill variant="primary" onClick={() => { const c = useCatalog.getState(); for (const id in c.sources) if (c.sources[id].status === "error") void c.retry(id) }}>{t("common.retry")}</Pill>
      </div>
    </Empty>
  )
}
