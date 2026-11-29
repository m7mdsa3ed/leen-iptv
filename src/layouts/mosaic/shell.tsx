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
 * Mosaic shell (mosaic.css "Bar"). Desktop, tablet, TV: one slim solid bar with a hairline under it: wordmark, the tabs as plain words
 * (the current one underlined in the accent), Search as a word too, then status chips, a mono clock and the profile. No fade, no floating pill:
 * the wall starts right under the rule. Phones: an app bar (wordmark on a tab page, else the page title) and a docked tab bar (tabs + Search).
 */
export default function Shell({ page, title, children, sub }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page) && !sub
  const chips = <><MetaQueueButton /><HealthButton /><InboxButton /></>
  const main = <main data-page-content className={cn("mo-main min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (mobile) return (
    <div className="mo-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar mo-bar">
        {root ? <><LeenWordmark className="h-5 text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="mo-bar-title">{title}</h1>}
        <span className="flex-1" />
        {status === "loading" && <RefreshCw aria-label={t("gtv.shell.updating")} className="size-4 animate-spin text-muted-foreground" />}
        {chips}
        <ProfileButton page={page} go={go} className="mo-avatar" avatarClass="size-8 text-sm" />
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="mo-tabbar">
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="mo-tabbar-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="mo-tabbar-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="mo-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar mo-bar">
        <div aria-hidden className="mo-brand"><LeenWordmark className={tv ? "h-7" : "h-6"} /></div>
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="mo-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route }) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="mo-tab">{label}</button>
          ))}
          <button type="button" data-nav data-pill aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="mo-tab mo-tab-search"><Search aria-hidden />{t("gtv.shell.search")}</button>
        </nav>
        <div className="mo-bar-end">
          {chips}
          <span className="mo-clock" role="status">
            {status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3.5", !tv && "animate-spin")} /></>}
            <Clock />
          </span>
          <ProfileButton page={page} go={go} className="mo-avatar" avatarClass={tv ? "size-10" : "size-8"} />
        </div>
      </header>
      {main}
    </div>
  )
}
