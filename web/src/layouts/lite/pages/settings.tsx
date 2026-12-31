import { useEffect, useRef } from "react"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { Avatar } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { isTv } from "@/lib/device"
import { useBackStep, useRoute } from "@/lib/nav"
import { useProfile } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"

/**
 * Lite settings: one column, one level at a time. `#/settings` = a plain index (account row, then each group's sections as text rows,
 * children indented); `#/settings/<sec>` = that section alone under a Back crumb and its title. The route is replaced, not pushed,
 * so the page moves focus itself. Back: a child section -> its parent -> the index (focus on its row) -> out of Settings.
 */
export default function Settings() {
  const t = useT()
  const { groups, open, section, select, close, parent } = useSettingsNav()
  const replace = useRoute((s) => s.replace)
  const toIndex = () => replace("settings")
  const up = parent ? close : toIndex
  useBackStep(open !== null, up)

  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return
      root.scrollTop = 0
      const target = open === null ? root.querySelector<HTMLElement>(`[data-sec="${prev}"]`) : root.querySelector<HTMLElement>(".lt-set-body [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
    }))
  }, [open])

  return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-8">
        <div className="lt-set">
          {open !== null ? <Page section={section} parent={parent} up={up} /> : <Index groups={groups} select={select} />}
        </div>
      </div>
    </Shell>
  )
}

function Index({ groups, select }: { groups: ReturnType<typeof useSettingsNav>["groups"]; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  return (
    <>
      <h2 className="lt-title">{t("gtv.settings.title")}</h2>
      {p && (
        <ul data-nav-group className="lt-list lt-set-list">
          <li>
            <button type="button" data-nav data-pill data-sec="account" data-autofocus="" onClick={() => select("account")} className="lt-row">
              <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-10 text-base" />
              <span className="lt-row-main"><span dir="auto" className="lt-row-title">{p.name}</span><span className="lt-sub">{email || t("gtv.settings.signIn")}</span></span>
              <ChevronRight aria-hidden className="lt-flag rtl-flip" />
            </button>
          </li>
        </ul>
      )}
      {groups.map((g, gi) => {
        const list = g.sections.flatMap((s) => [s, ...(s.children ?? [])]).filter((s) => s.key !== "account")
        if (!list.length) return null
        return (
          <section key={g.key} aria-label={g.title} className="lt-block">
            <h3 className="lt-sec-title">{g.title}</h3>
            <ul data-nav-group className="lt-list lt-set-list">
              {list.map((s, i) => (
                <li key={s.key}>
                  <button type="button" data-nav data-pill data-sec={s.key} data-autofocus={!p && gi === 0 && i === 0 ? "" : undefined} onClick={() => select(s.key)} className={cn("lt-row", s.parent && "lt-set-child")}>
                    <s.icon aria-hidden className="lt-flag" />
                    <span className="lt-row-main"><span className="lt-row-title">{s.title}</span><span className="lt-sub">{s.description}</span></span>
                    <ChevronRight aria-hidden className="lt-flag rtl-flip" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function Page({ section, parent, up }: { section: SectionDef; parent: SectionDef | null; up: () => void }) {
  const t = useT()
  return (
    <div key={section.key}>
      {!isTv && <button type="button" data-nav data-pill onClick={up} className="lt-btn lt-crumb"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}</button>}
      <header className="lt-set-head">
        <h2 className="lt-title">{section.title}</h2>
        <p className="lt-sub">{section.description}</p>
      </header>
      <div className="lt-set-body"><SettingsOutlet /></div>
    </div>
  )
}
