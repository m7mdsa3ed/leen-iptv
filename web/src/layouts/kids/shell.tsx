import { Lock, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import { LeenWordmark } from "@/components/gtv"
import { Clock } from "@/components/tv/ui"
import { useShellNav } from "../shared"
import type { ShellProps } from "../types"
import { TONES, useNoPalette } from "./parts"

/**
 * Kids shell (kids.css "Bar" / "Tab bar"). Flat: four big icon tabs, each its own colour, and nothing else to open; no search, no status chips,
 * no menus. The only door out is the small Grown-ups button (Settings, which asks a grown-up first). Desktop / TV: a bar over the page
 * (wordmark, tabs centred, clock, Grown-ups); phones: an app bar (wordmark or page title, Grown-ups) and a docked bar of the four tabs.
 * The shared search palette lists the whole catalog, so it is kept closed (useNoPalette).
 */
export default function Shell({ page, title, children }: ShellProps) {
  const t = useT()
  const { tabs, go, status, mobile, tv } = useShellNav(page)
  const root = tabs.some((x) => x.key === page)
  useNoPalette()
  const grown = (
    <button type="button" data-nav data-pill aria-current={page === "settings" ? "page" : undefined} aria-label={t("kd.shell.grownUps")} title={t("kd.shell.grownUps")} onClick={() => go("settings")} className="kd-grown">
      <Lock aria-hidden />{!mobile && <span>{t("kd.shell.grownUps")}</span>}
    </button>
  )
  const busy = status === "loading" && <RefreshCw role="status" aria-label={t("gtv.shell.updating")} className={cn("size-4 text-muted-foreground", !tv && "animate-spin")} />
  const main = <main data-page-content className={cn("min-h-0 flex-1 ps-[var(--gs)] pe-[var(--gx)] pb-[var(--content-b)] pt-[var(--content-t)] [scroll-padding-top:var(--content-t)]", tv ? "overflow-hidden" : "overflow-y-auto")}>{children}</main>

  if (mobile) return (
    <div className="kd-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar kd-appbar">
        {root ? <><LeenWordmark className="h-6 text-foreground" /><h1 className="sr-only">{title}</h1></> : <h1 dir="auto" className="kd-appbar-title">{title}</h1>}
        <span className="flex-1" />
        {busy}
        {grown}
      </header>
      {main}
      <nav data-nav-wrap aria-label={t("gtv.shell.main")} className="kd-tabbar">
        {tabs.map(({ key: k, label, route, icon: Icon }, i) => (
          <button key={k} type="button" data-nav data-tone={TONES[i % TONES.length]} data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="kd-tabbar-item">
            <span aria-hidden className="kd-blob"><Icon /></span><span className="max-w-full truncate">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )

  return (
    <div className="kd-shell relative flex h-full w-full flex-col overflow-hidden text-foreground">
      <header className="topbar kd-bar">
        <div aria-hidden className="kd-brand"><LeenWordmark className={cn("text-foreground", tv ? "h-9" : "h-8")} /></div>
        <h1 className="sr-only">{title}</h1>
        <nav data-nav-group data-nav-wrap aria-label={t("gtv.shell.main")} className="kd-tabs no-scrollbar">
          {tabs.map(({ key: k, label, route, icon: Icon }, i) => (
            <button key={k} type="button" data-nav data-pill data-tone={TONES[i % TONES.length]} data-nav-home={k === page ? "" : undefined} aria-current={k === page ? "page" : undefined} onClick={() => go(route)} className="kd-tab">
              <span aria-hidden className="kd-blob"><Icon /></span><span className="truncate">{label}</span>
            </button>
          ))}
        </nav>
        <div className="kd-bar-end">
          {busy}
          <span className="kd-clock"><Clock /></span>
          {grown}
        </div>
      </header>
      {main}
    </div>
  )
}
