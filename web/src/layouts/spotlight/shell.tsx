import { useRef, type UIEvent } from "react"
import { ChevronDown, Plus, RefreshCw, Search, Server, Settings } from "lucide-react"
import { SourceMark } from "@/components/source/SourceMark"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { useSourceFilter } from "@/layouts/hooks/use-source-filter"
import { cn } from "@/lib/utils"
import { fmt, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { LeenWordmark } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { Glide } from "@/components/tv/glide"
import { openSection } from "@/settings/open"
import { AskButton } from "@/voice/button"
import { useShellNav } from "../shared"
import { useRest, useRested } from "./rest"
import type { ShellProps } from "../types"

/**
 * Spotlight shell, after the TV app's bar (tv/crates/leen/src/screens/header.rs; spotlight.css "Bar" / "Tab bar").
 * Desktop, tablet, TV: one flat line on the page itself. The wordmark, the tabs as words with a short red bar gliding under the open one, Search; at the end
 * the source picker (two sources or more), Ask Leen, Settings and the clock. Lookups, sources and notifications show there only while there is something to say about them. Once the page has moved
 * under the bar it blurs away there (data-scrolled). It is a header.topbar, so the D-pad rules hold (Down = the first row on screen, Back from a page returns
 * to the lit tab). Phones: an app bar (wordmark on a tab page, else the page title; the same end) and a tab bar that floats over the foot of the page: the tabs + Search.
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const noSource = useApp((s) => !s.sources.some((x) => x.enabled !== false))
  const rest = useRest(350)
  const rested = useRested((s) => s.tab)
  const bar = useRef<HTMLElement>(null)
  const root = tabs.some((x) => x.key === page)
  // only the page's own scroller counts: rails and side panes scroll too
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.target as HTMLElement
    if (el === e.currentTarget || el.matches(".under-top, [data-vscroll]")) bar.current?.toggleAttribute("data-scrolled", el.scrollTop > 8)
  }
  const main = <main data-page-content onScrollCapture={onScroll} className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>
  const end = (
    <div data-nav-group className="sp-end">
      <Glide />
      {status === "loading" && <span role="status" className="sp-busy"><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn(!tv && "animate-spin")} /></span>}
      <MetaQueueButton cap />
      {noSource
        ? <button type="button" data-nav data-pill onClick={() => openSection("sources")} className="sp-item"><Plus aria-hidden />{t("sp.bar.addSource")}</button>
        : <HealthButton cap />}
      <InboxButton cap />
      <SourcePick />
      <AskButton mobile={mobile} />
      <button type="button" data-nav data-pill data-autofocus={page === "settings" ? "" : undefined} aria-label={t("common.settings")} title={t("common.settings")} aria-current={page === "settings" ? "page" : undefined} onClick={() => go("settings")} className="sp-item sp-item-icon"><Settings aria-hidden /></button>
      {!mobile && <span className="sp-clock"><Clock /></span>}
    </div>
  )

  if (mobile) return (
    <div className="sp-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header ref={bar} className="topbar sp-appbar">
        {root ? <><LeenWordmark className="h-[1.375rem] text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="sp-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {end}
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="sp-tabbar">
        <Glide name="tabbar" follow={false} />
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="sp-tabbar-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav data-pill aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="sp-tabbar-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="sp-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header ref={bar} className="topbar sp-bar">
        <div aria-hidden className="sp-brand"><LeenWordmark className="h-[2.2rem] text-foreground" /></div>
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="sp-tabs no-scrollbar">
          <Glide name="tabs" mark="under" fill={false} />
          {tabs.map(({ key: k, label, route }) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} data-autofocus={k === page && rested === k ? "" : undefined} onClick={() => { useRested.setState({ tab: undefined }); go(route) }} {...(tv && k !== page ? rest(() => { useRested.setState({ tab: k }); go(route) }) : {})} className="sp-item">{label}</button>
          ))}
          <button type="button" data-nav data-pill aria-label={t("gtv.shell.search")} title={t("gtv.shell.search")} aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="sp-item sp-item-icon"><Search aria-hidden /></button>
        </nav>
        <div className="flex min-w-0 flex-1 items-center">{end}</div>
      </header>
      {main}
    </div>
  )
}

/** "All sources", or the one every page is kept to: opens the list of them. Nothing with a single source. */
function SourcePick() {
  const t = useT()
  const { sources, filter, only, clear, multi } = useSourceFilter()
  if (!multi) return null
  const one = filter.length === 1 ? sources.find((s) => s.id === filter[0]) : undefined
  const label = one ? one.title : filter.length ? fmt.plural("sp.cats.sources", filter.length) : t("sp.cats.allSources") // several: picked in another layout
  const items = [
    { label: t("sp.cats.allSources"), icon: <Server aria-hidden className="size-4" />, checked: !filter.length, run: clear },
    ...sources.map((s) => ({ label: s.title, detail: fmt.number(s.count), icon: <span className="grid size-4 shrink-0 place-items-center"><SourceMark type={s.type} color={s.color} /></span>, checked: s === one, run: () => only(s.id) })),
  ]
  return <ActionsMenu items={items} trigger={(o) => (
    <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} aria-label={`${t("source.label")}: ${label}`} onClick={o.toggle} className={cn("sp-item sp-src", !filter.length && "sp-src-any")}>
      {one ? <SourceMark type={one.type} color={one.color} /> : <Server aria-hidden />}<bdi>{label}</bdi><ChevronDown aria-hidden className="opacity-60" />
    </button>
  )} />
}
