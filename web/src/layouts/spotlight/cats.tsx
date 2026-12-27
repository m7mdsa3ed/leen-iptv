import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react"
import { createPortal, flushSync } from "react-dom"
import { ArrowUpRight, History, LayoutGrid, List, ListPlus, Lock, Star, X } from "lucide-react"
import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { openListModal } from "@/components/tv/lists"
import { askPin, groupLabel } from "@/components/tv/ui"
import { useStable } from "@/layouts/hooks/use-category"
import { Glide } from "@/components/tv/glide"
import { useMode } from "@/lib/device"
import { useLeave } from "@/lib/motion"
import { fmt, useT } from "@/lib/i18n"
import { findLock } from "@/lib/merge-pure"
import { KEY, useBackStep, useRoute } from "@/lib/nav"
import { catNavOf, useApp, useLists, useProfile } from "@/lib/store"
import type { Kind } from "@/lib/types"
import { useRest } from "./rest"

const PAGE = { live: "live", movie: "movies", series: "series" } as const

/** The categories are a column at the side of the page (Settings > Navigation > Categories) and the window has room for it. */
export function useSideCats() {
  const side = useApp((s) => catNavOf(s.settings) === "sidebar")
  const mode = useMode()
  const wide = useSyncExternalStore(onWide, () => WIDE.matches)
  return side && mode !== "mobile" && wide
}
const WIDE = window.matchMedia("(min-width: 900px)")
const onWide = (f: () => void) => { WIDE.addEventListener("change", f); return () => WIDE.removeEventListener("change", f) }

/**
 * The categories of Movies, Shows and Live, after the TV app's (tv/crates/leen/src/screens/cats.rs), the person's own lists (Continue watching, Favorites) first.
 * `side` = a column under the page's title, beside the list (a closed column for the D-pad, nav.ts "Side navigation rails"); else a "Categories" button and a strip
 * of pills, and the button opens a sheet with all of them at once. OK / a click opens one; CH+ and CH- step through them from anywhere on the page.
 * `opens` = pills with a page of their own (genres). Yellow (TV) or right-click / long-press toggles the parental lock.
 */
export function Cats({ kind, title, items, active, onPick, opens, side }: { side?: boolean; kind: Kind; title: string; items: string[]; active: string; onPick: (g: string) => void; opens?: (g: string) => boolean }) {
  const t = useT()
  const [sheet, setSheet] = useState(false)
  const mode = useMode()
  const p = useProfile()
  const toggleLock = useApp((s) => s.toggleLock)
  const lists = useLists()
  const count = useGroupCount(kind)
  const rest = useRest(450)
  const row = useRef<HTMLElement>(null)
  const isList = (g: string) => kind === "live" && lists.some((l) => l.name === g)
  const own = (g: string) => g === ALL || g === CONT || g === FAV
  const lockKey = (g: string) => findLock(p?.locked ?? [], kind, g)
  const lock = async (g: string) => {
    if (own(g) || !p?.pin || opens?.(g)) return
    const k = lockKey(g)
    if (k && !(await askPin(p.pin))) return
    toggleLock(k ?? `${kind}|${g}`)
  }

  // the open category stays in view when it changes from elsewhere (CH+/CH-, the sheet)
  useEffect(() => { row.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" }) }, [active])

  const step = useStable((d: 1 | -1) => {
    const list = items.filter((g) => !opens?.(g))
    if (list.length > 1) onPick(list[(list.indexOf(active) + d + list.length) % list.length])
  })
  useEffect(() => {
    // before nav.ts, where the channel keys page through a list; this page may be a hidden tab, so only while it is the one shown
    const on = (e: KeyboardEvent) => {
      const d = e.keyCode === KEY.chUp ? 1 : e.keyCode === KEY.chDown ? -1 : 0
      const st = useRoute.getState().stack
      if (!d || st[st.length - 1].name !== PAGE[kind] || document.querySelector("[data-modal]")) return
      e.preventDefault()
      e.stopImmediatePropagation()
      step(d)
    }
    window.addEventListener("keydown", on, true)
    return () => window.removeEventListener("keydown", on, true)
  }, [kind, step])

  const icon = (g: string) => g === CONT ? <History aria-hidden /> : g === FAV ? <Star aria-hidden /> : isList(g) ? <List aria-hidden /> : null
  const menu = (g: string) => ({
    onKeyDown: (e: React.KeyboardEvent) => { if (e.keyCode === KEY.yellow) void lock(g) },
    onContextMenu: (e: React.MouseEvent) => { if (mode !== "tv" && p?.pin && !own(g) && !opens?.(g)) { e.preventDefault(); void lock(g) } },
  })
  const pill = (g: string, cls: string, n?: number) => (
    <button key={g} type="button" data-nav data-pill data-autofocus={g === active && !side ? "" : undefined} aria-pressed={opens?.(g) ? undefined : g === active} onClick={() => onPick(g)} {...menu(g)} {...(opens?.(g) || lockKey(g) ? {} : rest(() => { if (g !== active) onPick(g) }))} className={cls}>
      {icon(g)}{lockKey(g) && <Lock aria-hidden />}<bdi>{groupLabel(g, t)}</bdi>{n != null && <span className="sp-side-n">{fmt.number(n)}</span>}{opens?.(g) && <ArrowUpRight aria-hidden className="rtl-flip opacity-60" />}
    </button>
  )
  const newList = kind === "live" && <button type="button" data-nav data-pill onClick={() => openListModal()} className={side ? "sp-side-item" : "sp-cat"}><ListPlus aria-hidden /><bdi>{t("nav.lists.new")}</bdi></button>
  if (side) return (
    <div className="sp-side under-top under-bottom no-scrollbar">
      <h2 className="sp-page-title">{title}</h2>
      <nav ref={row as RefObject<HTMLElement>} data-nav-rail="top" data-nav-aside aria-label={t("sp.cats.all")} className="sp-side-list">
        <Glide mark="side" />
        {items.map((g) => pill(g, "sp-side-item", count(g)))}
        {newList}
      </nav>
    </div>
  )
  return (
    <div className="sp-cats">
      <button type="button" data-nav data-pill aria-haspopup="dialog" aria-expanded={sheet} onClick={() => setSheet(true)} className="sp-cat sp-cat-all"><LayoutGrid aria-hidden />{t("sp.cats.all")}</button>
      <div ref={row as RefObject<HTMLDivElement>} data-nav-group="memory" data-scroll-x className="sp-cats-row no-scrollbar">
        <Glide />
        {items.map((g) => pill(g, "sp-cat"))}
        {newList}
      </div>
      {sheet && createPortal(<Sheet title={title} items={items} active={active} count={count} icon={icon} locked={(g) => !!lockKey(g)} opens={opens} close={() => flushSync(() => setSheet(false))} onPick={onPick} />, document.body)}
    </div>
  )
}

/** Every category at once, over the page: four columns on a TV, as many as fit elsewhere. Focus starts on the open one. */
function Sheet({ title, items, active, count, icon, locked, opens, close, onPick }: { title: string; items: string[]; active: string; count: (g: string) => number | undefined; icon: (g: string) => React.ReactNode; locked: (g: string) => boolean; opens?: (g: string) => boolean; close: () => void; onPick: (g: string) => void }) {
  const t = useT()
  const cur = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useLeave(root)
  useBackStep(true, close)
  useEffect(() => { cur.current?.scrollIntoView({ block: "center" }); cur.current?.focus({ preventScroll: true }) }, [])
  return (
    <div ref={root} data-modal role="dialog" aria-modal="true" aria-label={`${title}: ${t("sp.cats.all")}`} onClick={(e) => e.target === e.currentTarget && close()} className="sp-over sp-over-sheet m-fade">
      <div className="sp-sheet sp-glass m-pop">
        <div className="sp-sheet-head">
          <h2 className="sp-sheet-title">{title}</h2><span className="sp-count">{fmt.plural("sp.cats.count", items.length)}</span>
          <button type="button" data-nav data-pill aria-label={t("common.close")} onClick={close} className="sp-item sp-item-icon ms-auto"><X aria-hidden /></button>
        </div>
        <div className="sp-sheet-grid no-scrollbar">
          <Glide />
          {items.map((g) => {
            const n = count(g)
            return (
              <button key={g} ref={g === active ? cur : undefined} type="button" data-nav data-pill data-autofocus={g === active ? "" : undefined} aria-pressed={opens?.(g) ? undefined : g === active} onClick={() => { close(); onPick(g) }} className="sp-door">
                {icon(g)}{locked(g) && <Lock aria-hidden />}
                <span className="min-w-0 flex-1"><bdi className="sp-door-name">{groupLabel(g, t)}</bdi>{n != null && <span className="sp-door-n">{fmt.number(n)}</span>}</span>
                {opens?.(g) && <ArrowUpRight aria-hidden className="rtl-flip opacity-60" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
