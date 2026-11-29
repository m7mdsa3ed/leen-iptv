import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { LeenWordmark } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { ProfileButton, useShellNav } from "../shared"
import type { ShellProps } from "../types"

/**
 * Spotlight shell (spotlight.css "Bar" / "Tab bar").
 * Desktop, tablet, TV: a transparent bar over the page: the wordmark at the start, ONE floating pill in the centre holding the tabs and Search
 * (tvOS), the status chips, the clock and the profile (opens Settings) at the end. It is a header.topbar, so the D-pad rules hold
 * (Down = the first row on screen, Back from a page returns to the lit tab).
 * Phones: an app bar (wordmark on a tab page, else the page title; status chips; profile) and a docked tab bar at the bottom: the tabs + Search.
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page)
  const chips = <><MetaQueueButton /><HealthButton /><InboxButton /></>
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (mobile) return (
    <div className="sp-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar sp-appbar">
        {root ? <><LeenWordmark className="h-[1.375rem] text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="sp-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {status === "loading" && <RefreshCw aria-label={t("gtv.shell.updating")} className="size-4 animate-spin text-muted-foreground" />}
        {chips}
        <ProfileButton page={page} go={go} className="sp-avatar" avatarClass="size-8 text-sm" />
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="sp-tabbar">
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="sp-tabbar-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="sp-tabbar-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="sp-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar sp-bar">
        <div aria-hidden className="sp-brand"><LeenWordmark className={cn("text-foreground", tv ? "h-8" : "h-7")} /></div>
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="sp-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route }) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="sp-tab">{label}</button>
          ))}
          <button type="button" data-nav data-pill aria-label={t("gtv.shell.search")} title={t("gtv.shell.search")} aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="sp-tab sp-tab-icon"><Search aria-hidden /></button>
        </nav>
        <div className="sp-bar-end">
          {chips}
          <span className="sp-clock" role="status">
            {status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3.5", !tv && "animate-spin")} /></>}
            <Clock />
          </span>
          <ProfileButton page={page} go={go} className="sp-avatar" avatarClass={tv ? "size-10" : "size-9"} />
        </div>
      </header>
      {main}
    </div>
  )
}
