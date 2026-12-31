import { useEffect, useRef } from "react"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { Avatar } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { isTv, useMode } from "@/lib/device"
import { useBackStep, useRoute } from "@/lib/nav"
import { useProfile } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"

type Groups = ReturnType<typeof useSettingsNav>["groups"]

/**
 * Mosaic settings = an index. Desktop / TV: a dense two-column index of EVERY section (groups as numbered headings, sections as numbered lines)
 * on the start side, and the open section beside it (the outlet). Picking a line only swaps the outlet; Back: a child section goes to its
 * parent, then from the outlet to the open section's line, then Settings closes. Without a section the first one is shown (the URL stays #/settings).
 * Phones: one column: the index, or the open section full width with a Back crumb (Back: child -> parent -> index -> out).
 */
export default function Settings() {
  const t = useT()
  const nav = useSettingsNav()
  const { groups, open, key, section, select, close, parent } = nav
  const mobile = useMode() === "mobile"
  const replace = useRoute((s) => s.replace)
  const toIndex = () => replace("settings")
  const ref = useRef<HTMLDivElement>(null)
  // phones: a section is a level of its own (child -> parent -> index -> out). Desktop / TV: a child goes to its parent; Back from the outlet
  // otherwise lands on the open section's index line first (it is the page's [data-nav-home]), then leaves Settings.
  useBackStep(mobile ? open !== null : !!parent, () => (parent ? close() : toIndex()))
  // the route is replaced, not pushed: move focus ourselves (phones: into the section / back to its line)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    if (!mobile) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return
      const target = open === null ? root.querySelector<HTMLElement>(`[data-sec="${prev}"]`) : root.querySelector<HTMLElement>(".mo-set-out [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
      else root.scrollTop = 0
    }))
  }, [open, mobile])

  if (mobile) return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {open === null ? <Index groups={groups} current={null} select={select} /> : (
          <div key={section.key} className="mo-set-out">
            <button type="button" data-nav data-pill onClick={parent ? close : toIndex} className="mo-crumb"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}</button>
            <SectionHead s={section} />
            <SettingsOutlet />
          </div>
        )}
      </div>
    </Shell>
  )

  return (
    <Shell page="settings" title={section.title}>
      <div ref={ref} className="mo-set">
        <nav aria-label={t("gtv.settings.title")} className="mo-set-index under-top under-bottom">
          <Index groups={groups} current={key} select={select} />
        </nav>
        <div className="mo-set-out under-top under-bottom">
          <div key={section.key} className="m-fade">
            {parent && !isTv && <button type="button" data-nav data-pill onClick={close} className="mo-crumb"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent.title}</button>}
            <SectionHead s={section} />
            <SettingsOutlet />
          </div>
        </div>
      </div>
    </Shell>
  )
}

function SectionHead({ s }: { s: SectionDef }) {
  return (
    <header className="mo-set-head">
      <span aria-hidden className="mo-set-ico"><s.icon /></span>
      <div className="min-w-0"><h2 className="mo-title">{s.title}</h2><p className="mo-muted mt-1">{s.description}</p></div>
    </header>
  )
}

/** The index: account line, then each group as a numbered heading over its sections in two columns (children indented under their parent). */
function Index({ groups, current, select }: { groups: Groups; current: string | null; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  const line = (s: SectionDef, n: string, child = false) => {
    const on = s.key === current
    return (
      <button key={s.key} type="button" data-nav data-pill data-sec={s.key} data-nav-home={on ? "" : undefined} data-autofocus={on || (current === null && s.key === "account") ? "" : undefined}
        aria-current={on ? "page" : undefined} onClick={() => select(s.key)} className={cn("mo-set-line", child && "mo-set-child")}>
        <span aria-hidden className="mo-set-n">{n}</span>
        <s.icon aria-hidden className="size-4 shrink-0" />
        <span className="min-w-0 flex-1"><span className="block truncate">{s.title}</span><span className="mo-set-desc">{s.description}</span></span>
        <ChevronRight aria-hidden className="rtl-flip size-4 shrink-0 opacity-50" />
      </button>
    )
  }
  return (
    <div data-nav-group="memory" className="mo-set-list">
      {p && (
        <button type="button" data-nav data-pill data-sec="account" aria-current={current === "account" ? "page" : undefined} data-autofocus={current === null || current === "account" ? "" : undefined} onClick={() => select("account")} className="mo-set-me">
          <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="mo-set-avatar" />
          <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-lg font-semibold">{p.name}</span><span className="mo-set-desc">{email || t("gtv.settings.signIn")}</span></span>
        </button>
      )}
      {groups.map((g, gi) => {
        const list = g.sections.filter((s) => s.key !== "account")
        if (!list.length) return null
        const gn = fmt.digits(String(gi + 1).padStart(2, "0"))
        return (
          <section key={g.key} aria-label={g.title} className="mo-set-group">
            <h3 className="mo-set-gtitle"><span aria-hidden className="mo-set-n">{gn}</span>{g.title}</h3>
            <div className="mo-set-lines">
              {list.flatMap((s, si) => [line(s, `${gn}.${fmt.digits(si + 1)}`), ...(s.children ?? []).map((c, ci) => line(c, `${gn}.${fmt.digits(si + 1)}.${fmt.digits(ci + 1)}`, true))])}
            </div>
          </section>
        )
      })}
    </div>
  )
}
