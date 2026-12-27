import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { fmt, useT } from "@/lib/i18n"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { LeenWordmark } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { ProfileButton, useShellNav } from "../shared"
import type { ShellProps } from "../types"

/**
 * Reel shell (reel.css "Bar"). The bar is a slate over the full-bleed art: the wordmark, then the tabs as numbered reel labels
 * ("01 For you  02 Movies ...", the current one carries a signal bar under it), Search, the status chips, the clock and the profile.
 * It is a header.topbar, so the D-pad rules hold (Down = the stage's Play, Back from a page returns to the lit tab).
 * Phones: an app bar (wordmark on a tab page, else the page title; chips; profile) and a docked bar of the tabs + Search at the bottom.
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page)
  const chips = <><MetaQueueButton /><HealthButton /><InboxButton /></>
  const main = <main data-page-content className={cn("rl-main min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (mobile) return (
    <div className="rl-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar rl-appbar">
        {root ? <><LeenWordmark className="h-[1.25rem] text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="rl-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {status === "loading" && <RefreshCw aria-label={t("gtv.shell.updating")} className="size-4 animate-spin text-muted-foreground" />}
        {chips}
        <ProfileButton page={page} go={go} className="rl-avatar" avatarClass="size-8 text-sm" />
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="rl-dock">
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="rl-dock-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="rl-dock-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="rl-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar rl-bar">
        <LeenWordmark className={cn("rl-brand text-foreground", tv ? "h-7" : "h-6")} />
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="rl-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route }, n) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="rl-tab">
              <span aria-hidden dir="ltr" className="rl-tab-n">{fmt.digits(String(n + 1).padStart(2, "0"))}</span>{label}
            </button>
          ))}
          <button type="button" data-nav data-pill aria-label={t("gtv.shell.search")} title={t("gtv.shell.search")} aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="rl-tab rl-tab-icon"><Search aria-hidden /></button>
        </nav>
        <div className="rl-bar-end">
          {chips}
          <span className="rl-clock" role="status">
            {status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3.5", !tv && "animate-spin")} /></>}
            <Clock />
          </span>
          <ProfileButton page={page} go={go} className="rl-avatar" avatarClass={tv ? "size-10" : "size-9"} />
        </div>
      </header>
      {main}
    </div>
  )
}
