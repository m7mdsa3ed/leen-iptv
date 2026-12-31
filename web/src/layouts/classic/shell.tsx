import { useState } from "react"
import { ChevronRight, RefreshCw, Search, Settings, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import { MetaQueueButton } from "@/components/tv/meta-queue"
import { InboxButton } from "@/components/tv/inbox"
import { HealthButton } from "@/components/tv/health"
import { Avatar, LeenMark, LeenWordmark, Pill, RailItem } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { useBackStep } from "@/lib/nav"
import { useShellNav } from "../shared"
import type { ShellProps } from "../types"

/**
 * Classic shell. Desktop / TV: a full-height SOLID side rail at the inline start with labelled items (brand + clock, Search and the tabs,
 * then the status items and the profile at the foot). Touch tablets and narrow windows: the same rail compacted to icons with captions.
 * Phones: a slim app bar and a solid bottom bar docked to the screen edge (tabs + Search as equal cells). Look: classic/layout.css.
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, profile, mobile, tv } = useShellNav(page)
  const [menu, setMenu] = useState(false)
  useBackStep(menu, () => setMenu(false))
  const pick = (k: string) => { setMenu(false); go(k) }
  const BAR = 4 // the bottom bar holds 4 tabs + Search; any further tab lives in the menu sheet
  const more = tabs.slice(BAR)
  const inMore = more.some((x) => x.key === page)
  const root = tabs.some((x) => x.key === page)
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (!mobile) return (
    <div className="has-rail cl-shell relative flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">{title}</h1>
      {main}
      <aside className="cl-rail">
        <nav data-nav-rail data-nav-aside aria-label={t("gtv.shell.main")} className="cl-rail-nav no-scrollbar">
          <div className="cl-rail-brand">
            <LeenWordmark className="cl-rail-word h-6 text-foreground" />
            <LeenMark className="cl-rail-mark size-10" />
            <div className="cl-rail-clock" role="status">
              {status === "loading" && <><span className="sr-only">{t("gtv.shell.updating")}</span><RefreshCw aria-hidden className={cn("size-3", !tv && "animate-spin")} /></>}
              <Clock />
            </div>
          </div>
          <div className="cl-rail-group">
            <RailItem label={t("gtv.shell.search")} current={page === "search"} onClick={() => go("search")}><Search /></RailItem>
            <div aria-hidden className="cl-rail-cap">{t("gtv.shell.browse")}</div>
            {tabs.map(({ key: k, label, route, icon: Icon }) => (
              <RailItem key={k} label={label} current={k === page} home={k === page} onClick={() => go(route)}><Icon /></RailItem>
            ))}
          </div>
          <div className="cl-rail-foot">
            <MetaQueueButton rail /><HealthButton rail /><InboxButton rail />
            <RailItem label={profile?.name ?? t("common.settings")} aria-label={profile?.name ? `${t("common.settings")} (${profile.name})` : t("common.settings")} current={page === "settings"} onClick={() => go("settings")} className="cl-rail-me">
              <Avatar name={profile?.name ?? "?"} color={profile?.color ?? "#5f6368"} photo={profile?.photo} icon={profile?.icon} className="gtv-rail-avatar" />
            </RailItem>
          </div>
        </nav>
      </aside>
    </div>
  )

  const tab = ({ key: k, label, route, icon: Icon }: (typeof tabs)[number]) => (
    <button key={k} data-nav data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="cl-tab">
      <Icon aria-hidden /><span className="max-w-full truncate">{label}</span>
    </button>
  )
  return (
    <div className="cl-shell relative flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      <header className="topbar cl-appbar">
        {root ? <><LeenMark className="size-8 shrink-0" /><LeenWordmark className="h-5 text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="cl-appbar-title min-w-0 truncate">{title}</h1>}
        <span className="flex-1" />
        {status === "loading" && <RefreshCw aria-label={t("gtv.shell.updating")} className="size-4 animate-spin text-muted-foreground" />}
        <MetaQueueButton /><HealthButton /><InboxButton />
        <button data-nav data-pill data-nav-home={inMore || page === "settings" ? "" : undefined} aria-current={inMore || page === "settings" ? "page" : undefined}
          aria-haspopup="dialog" aria-expanded={menu} aria-label={profile?.name ? `${t("gtv.shell.menu")} (${profile.name})` : t("gtv.shell.menu")} onClick={() => setMenu(true)} className="cl-avatar">
          <Avatar name={profile?.name ?? "?"} color={profile?.color ?? "#5f6368"} photo={profile?.photo} icon={profile?.icon} className="size-8 text-sm" />
        </button>
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="cl-tabbar">
        {tabs.slice(0, BAR).map(tab)}
        <button data-nav aria-current={page === "search" ? "page" : undefined} onClick={() => go("search")} className="cl-tab">
          <Search aria-hidden /><span className="max-w-full truncate">{t("gtv.shell.search")}</span>
        </button>
      </nav>
      {menu && (
        <div data-modal role="dialog" aria-modal="true" aria-label={t("gtv.shell.menu")} className="fixed inset-0 z-50 flex items-end bg-black/50 m-fade" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="cl-sheet m-rise w-full ps-[var(--gx)] pe-[var(--gx)] pb-[calc(var(--safe-b)+1rem)] pt-3">
            <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--fg-30)]" />
            <div className="cl-sheet-card">
              <Avatar name={profile?.name ?? "?"} color={profile?.color ?? "#5f6368"} photo={profile?.photo} icon={profile?.icon} className="size-12 text-lg" />
              <div className="min-w-0 flex-1">
                <div dir="auto" className="truncate text-lg font-semibold">{profile?.name}</div>
                <div className="truncate text-sm text-muted-foreground">{status === "loading" ? t("gtv.shell.updating") + " " : ""}<Clock /></div>
              </div>
              <Pill data-autofocus className="min-h-10 px-4 text-sm" onClick={() => pick("profiles")}><Users />{t("gtv.shell.switchProfile")}</Pill>
            </div>
            {more.length > 0 && (
              <div data-nav-group className="mt-3 grid grid-cols-3 gap-2">
                {more.map(({ key: k, label, route, icon: Icon }) => (
                  <button key={k} data-nav aria-current={k === page ? "page" : undefined} onClick={() => pick(route)} className="cl-sheet-row flex-col justify-center text-sm"><Icon className="size-6" />{label}</button>
                ))}
              </div>
            )}
            <button data-nav aria-current={page === "settings" ? "page" : undefined} onClick={() => pick("settings")} className="cl-sheet-row mt-2 w-full">
              <Settings className="size-5 text-muted-foreground" /><span className="flex-1 text-start">{t("common.settings")}</span><ChevronRight aria-hidden className="rtl-flip size-5 text-muted-foreground" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
