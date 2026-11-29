import { RefreshCw, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { LeenMark, LeenWordmark, RoundButton } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { ProfileButton, useShellNav } from "../shared"
import type { ShellProps } from "../types"

/**
 * Cinema shell (cinema.css "Marquee bar" / "Dock"). Desktop, tablet, TV: one marquee bar across the top: the mark + serif wordmark, the tabs as
 * letter-spaced caps with a gold underline on the current one, then the status chips (metadata queue, sources, notifications), the clock, Search
 * and the profile (opens Settings). Phones: the bar keeps the mark, the page title, Search and the profile; the tabs dock at the bottom.
 * The bar is a header.topbar, so the D-pad rules for it hold (Down = the first row on screen; Back from a page returns to the lit tab).
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>
  return (
    <div className="cn-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar cn-bar">
        <div aria-hidden className="cn-brand">
          {mobile ? <LeenMark className="size-8" /> : <LeenWordmark className={cn("text-foreground", tv ? "h-9" : "h-7")} />}
        </div>
        {mobile ? (
          <h1 dir="auto" className="cn-bar-title">{title}</h1>
        ) : (
          <>
            <h1 className="sr-only">{title}</h1>
            <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="cn-tabs no-scrollbar">
              {tabs.map(({ key: k, label, route }) => (
                <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="cn-tab">{label}</button>
              ))}
            </nav>
          </>
        )}
        <div className="cn-bar-end">
          <MetaQueueButton /><HealthButton /><InboxButton />
          {!mobile && (
            <span className="cn-clock" role="status">
              {status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3", !tv && "animate-spin")} /></>}
              <Clock />
            </span>
          )}
          <RoundButton label={t("gtv.shell.search")} title={t("gtv.shell.search")} active={page === "search"} onClick={() => go("search")} className="cn-icon-btn"><Search /></RoundButton>
          <ProfileButton page={page} go={go} className="cn-avatar-btn" avatarClass={tv ? "size-10" : "size-8"} />
        </div>
      </header>
      {main}
      {mobile && (
        <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="cn-dock">
          {tabs.map(({ key: k, label, route, icon: Icon }) => (
            <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="cn-dock-tab">
              <Icon aria-hidden className="size-5" /><span className="truncate">{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
