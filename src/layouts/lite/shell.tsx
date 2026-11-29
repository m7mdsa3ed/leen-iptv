import { Search } from "lucide-react"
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
 * Lite shell (lite.css "Bar"): one solid bar with a hairline under it, no gradient fade. The wordmark, the tabs as plain text keys
 * (the current one inverted) + Search, then a text "Updating" note, the status chips, the clock and the profile (opens Settings).
 * It is a header.topbar, so the D-pad rules hold. Phones: an app bar (wordmark on a tab page, else the page title) + a solid bottom tab bar.
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page)
  const chips = <><MetaQueueButton /><HealthButton /><InboxButton /></>
  const busy = status === "loading" && <span role="status" className="lt-busy">{t("gtv.shell.updating")}</span>
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (mobile) return (
    <div className="lt-shell relative flex h-full w-full flex-col overflow-hidden">
      <header className="topbar lt-bar">
        {root ? <><LeenWordmark className="lt-word" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="lt-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {busy}
        {chips}
        <ProfileButton page={page} go={go} className="lt-avatar" avatarClass="size-8 text-sm" />
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="lt-tabbar">
        {tabs.map(({ key: k, label, route, icon: Icon }) => (
          <button key={k} type="button" data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="lt-tabbar-item">
            <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
        <button type="button" data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="lt-tabbar-item">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="lt-shell relative flex h-full w-full flex-col overflow-hidden">
      <header className="topbar lt-bar">
        <LeenWordmark className="lt-word" />
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="lt-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route }) => (
            <button key={k} type="button" data-nav data-pill data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="lt-tab">{label}</button>
          ))}
          <button type="button" data-nav data-pill aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="lt-tab"><Search aria-hidden />{t("gtv.shell.search")}</button>
        </nav>
        <span className="flex-1" />
        {busy}
        {chips}
        <span className="lt-clock"><Clock /></span>
        <ProfileButton page={page} go={go} className="lt-avatar" avatarClass={tv ? "size-10" : "size-8 text-sm"} />
      </header>
      {main}
    </div>
  )
}
