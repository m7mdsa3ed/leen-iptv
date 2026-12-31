import { useEffect, useState } from "react"
import { ChevronDown, ChevronLeft } from "lucide-react"
import { Avatar, RoundButton } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { useMode } from "@/lib/device"
import { useBackStep } from "@/lib/nav"
import { useProfile } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { useT } from "@/lib/i18n"
import { useSettingsNav } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"
import { cn } from "@/lib/utils"
import "../settings.css"

// whichever element scrolls runs under the bars (index.css "Bars and safe areas"): the index and the outlet, or on mobile the whole screen
const UNDER = "under-top under-bottom"

/** Classic settings: a compact index column (account card, then each group's sections as dense rows with an accent bar on the current one)
 *  beside the open section under a display head; mobile = the section full width, the index in a bottom sheet. */
export default function Settings() {
  const t = useT()
  const { groups, open, key, section, select, close, parent } = useSettingsNav()
  const mobile = useMode() === "mobile"
  const p = useProfile()
  const email = useSync().session?.email
  const [sheet, setSheet] = useState(mobile && open === null)
  useBackStep(sheet, () => setSheet(false))
  const pick = (k: Parameters<typeof select>[0]) => { setSheet(false); select(k) }

  // Back / Esc from a child section on mobile returns to its parent first (capture: runs before the app's Back handler)
  useEffect(() => {
    if (!mobile || !parent || sheet) return
    const h = (e: KeyboardEvent) => {
      if ((e.keyCode === 461 || e.keyCode === 27) && !(e.keyCode === 27 && e.target instanceof HTMLInputElement) && !document.querySelector("[data-modal]")) { e.preventDefault(); e.stopImmediatePropagation(); close() }
    }
    window.addEventListener("keydown", h, true)
    return () => window.removeEventListener("keydown", h, true)
  }, [mobile, parent, sheet, close])

  const group = groups.find((g) => g.sections.some((s) => s.key === key || s.children?.some((c) => c.key === key)))
  const index = (
    <nav data-nav-group="memory" aria-label={t("gtv.settings.title")} className={cn("gtv-set-list", !mobile && UNDER)}>
      {p && (
        <button data-nav className="gtv-set-account text-start" onClick={() => pick("account")}>
          <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-11 text-xl" />
          <div className="min-w-0">
            <div dir="auto" className="truncate text-base font-semibold">{p.name}</div>
            <div className="truncate text-sm text-muted-foreground">{email || t("gtv.settings.signIn")}</div>
          </div>
        </button>
      )}
      {groups.map((g) => (
        <div key={g.key} className="gtv-set-group">
          <h3 className="gtv-set-cap">{g.title}</h3>
          {g.sections.map((s) => {
            const on = s.key === key && (!mobile || open !== null)
            return (
              <div key={s.key} className="flex flex-col">
                <button data-nav data-nav-home={on ? "" : undefined} data-autofocus={on && open !== null ? "" : undefined} aria-current={on ? "true" : undefined} title={s.description} className="gtv-set-item" onClick={() => pick(s.key)}>
                  <s.icon className="size-5 shrink-0" /><span className="min-w-0 flex-1 truncate text-start">{s.title}</span>
                </button>
                {s.children?.map((child) => {
                  const childOn = child.key === key && (!mobile || open !== null)
                  return <button key={child.key} data-nav data-nav-home={childOn ? "" : undefined} data-autofocus={childOn && open !== null ? "" : undefined} aria-current={childOn ? "true" : undefined} title={child.description} className="gtv-set-item gtv-set-child" onClick={() => pick(child.key)}><child.icon className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate text-start">{child.title}</span></button>
                })}
              </div>
            )
          })}
        </div>
      ))}
    </nav>
  )

  return (
    <Shell page="settings" title={t("gtv.settings.title")}>
      <div className={cn("gtv-set h-full", mobile && UNDER)}>
        {!mobile && index}
        <div className={cn("gtv-set-body", !mobile && UNDER)}>
          {mobile ? (
            <div className="mb-5 flex items-center gap-2">
              {parent && <RoundButton label={t("gtv.back")} onClick={close}><ChevronLeft className="rtl-flip" /></RoundButton>}
              <button data-nav aria-haspopup="dialog" aria-expanded={sheet} onClick={() => setSheet(true)} className="cl-pickbtn">
                <section.icon className="size-5 shrink-0" /><span className="truncate">{parent ? `${parent.title} / ${section.title}` : section.title}</span><ChevronDown className="size-5 shrink-0 opacity-60" />
              </button>
            </div>
          ) : (
            <header className="gtv-set-head">
              <span className="gtv-set-head-ico"><section.icon /></span>
              <div className="min-w-0">
                <div className="cl-kicker">{parent ? parent.title : group?.title}</div>
                <h2 className="cl-head-title">{section.title}</h2>
                {section.description && <p className="cl-head-sub">{section.description}</p>}
              </div>
            </header>
          )}
          <SettingsOutlet />
        </div>
      </div>
      {mobile && sheet && (
        <div data-modal role="dialog" aria-modal="true" aria-label={t("gtv.settings.title")} className="fixed inset-0 z-50 flex items-end bg-black/50 m-fade" onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="cl-sheet m-rise no-scrollbar max-h-[85vh] w-full overflow-y-auto px-[var(--gx)] pb-[calc(var(--safe-b)+1rem)] pt-3">
            <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--fg-30)]" />
            {index}
          </div>
        </div>
      )}
    </Shell>
  )
}
