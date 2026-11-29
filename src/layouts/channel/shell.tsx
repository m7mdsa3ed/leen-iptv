import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { LeenMark, LeenWordmark } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { ProfileButton, useShellNav } from "../shared"
import type { ShellProps } from "../types"

/**
 * Channel shell (channel.css "Bar"). A slim info bar like a set-top box banner: the mark + an ON AIR tally at the start,
 * the tabs as console keys + Search, then the status chips, the LED clock and the profile (opens Settings).
 * It is a header.topbar, so the D-pad rules hold (Down = the first row on screen, Back from a page returns to the lit tab).
 * Phones: an app bar (wordmark on a tab page, else the page title) and a docked bottom tab bar (tabs + Search).
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page)
  const chips = <><MetaQueueButton /><HealthButton /><InboxButton /></>
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>
  const loading = status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3.5", !tv && "animate-spin")} /></>

  if (mobile) return (
    <div className="ch-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar ch-appbar">
        {root ? <><LeenWordmark className="h-5 text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="ch-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {loading}
        {chips}
        <ProfileButton page={page} go={go} className="ch-avatar" avatarClass="size-8 text-sm" />
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="ch-tabbar">
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="ch-tabbar-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="ch-tabbar-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="ch-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar ch-bar">
        <div aria-hidden className="ch-brand">
          <LeenMark className="ch-mark" />
          <LeenWordmark className="ch-word text-foreground" />
          <span className="ch-tally ch-tally-bar"><span className="ch-lamp" />{t("ch.shell.onAir")}</span>
        </div>
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="ch-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route, icon: Icon }) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="ch-tab">
              <Icon aria-hidden />{label}
            </button>
          ))}
          <button type="button" data-nav data-pill aria-label={t("gtv.shell.search")} title={t("gtv.shell.search")} aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="ch-tab ch-tab-icon"><Search aria-hidden /></button>
        </nav>
        <div className="ch-bar-end">
          {chips}
          <span className="ch-clock">{loading}<span className="ch-led"><Clock /></span></span>
          <ProfileButton page={page} go={go} className="ch-avatar" avatarClass={tv ? "size-10" : "size-8"} />
        </div>
      </header>
      {main}
    </div>
  )
}
