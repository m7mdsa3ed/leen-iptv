import { useEffect, useRef } from "react"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { Avatar } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { Glide } from "@/components/tv/glide"
import { isTv, useMode } from "@/lib/device"
import { useBackStep, useRoute } from "@/lib/nav"
import { useProfile } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { useT } from "@/lib/i18n"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"

/**
 * Spotlight settings (spotlight.css "Settings"). No sidebar: two levels, like a phone's settings app or tvOS.
 * 1. The hub (`#/settings`): who is signed in, then one grid of section tiles per group (icon, title, one line of what is inside).
 * 2. A section (`#/settings/<sec>`) is a full page: Back + the group name, the section title and description, a strip of the other sections of
 *    the same group (jump sideways without going up), then the section itself. Back: a child section -> its parent -> the hub -> out of Settings.
 * Same route, same `useSettingsNav`, same section components as every layout.
 */
export default function Settings() {
  const t = useT()
  const { groups, open, section, select, close, parent } = useSettingsNav()
  const replace = useRoute((s) => s.replace)
  const toHub = () => replace("settings")
  useBackStep(open !== null, parent ? close : toHub) // a section is a level of its own: Back goes up one, never straight out of Settings
  // the route is replaced, not pushed, so the page stays mounted: move focus ourselves. Into a section = its first control; back to the hub = the tile it came from.
  const from = useRef<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return // a dialog holds focus on purpose
      const target = open === null
        ? root.querySelector<HTMLElement>(`[data-sec="${from.current ?? prev}"]`)
        : root.querySelector<HTMLElement>(".sp-set-body [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      if (open !== null && prev === null) from.current = open
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
      else root.scrollTop = 0
    }))
  }, [open])
  return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {open === null ? <Hub groups={groups} select={select} /> : <Page key={section.key} groups={groups} section={section} parent={parent} select={select} up={parent ? close : toHub} />}
      </div>
    </Shell>
  )
}

type Groups = ReturnType<typeof useSettingsNav>["groups"]

function Hub({ groups, select }: { groups: Groups; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  const tv = useMode() === "tv"
  return (
    <div className="sp-set-hub m-rise">
      <div className="sp-page-head"><h2 className="sp-page-title">{t("gtv.settings.title")}</h2></div>
      {p && (
        <button type="button" data-nav data-pill data-autofocus="" data-sec="account" onClick={() => select("account")} className="sp-set-me">
          <Avatar name={p.name} color={p.color} photo={p.photo} className={tv ? "size-16 text-2xl" : "size-14 text-xl"} />
          <span className="min-w-0 flex-1">
            <span dir="auto" className="block truncate text-xl font-semibold">{p.name}</span>
            <span className="block truncate text-sm text-muted-foreground">{email || t("gtv.settings.signIn")}</span>
          </span>
          <ChevronRight aria-hidden className="rtl-flip size-5 shrink-0 text-muted-foreground" />
        </button>
      )}
      {groups.map((g) => {
        const list = g.sections.flatMap((s) => [s, ...(s.children ?? [])]).filter((s) => s.key !== "account")
        if (!list.length) return null
        return (
          <section key={g.key} className="sp-set-group" aria-label={g.title}>
            <h3 className="sp-set-group-title">{g.title}</h3>
            <div data-nav-group className="sp-set-tiles">
              {list.map((s) => (
                <button key={s.key} type="button" data-nav data-pill data-sec={s.key} onClick={() => select(s.key)} className="sp-set-tile">
                  <span aria-hidden className="sp-set-ico"><s.icon /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{s.title}</span>
                    <span className="sp-set-desc">{s.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function Page({ groups, section, parent, select, up }: { groups: Groups; section: SectionDef; parent: SectionDef | null; select: (k: SectionDef["key"]) => void; up: () => void }) {
  const t = useT()
  const group = groups.find((g) => g.key === section.group)
  const siblings = group ? group.sections.flatMap((s) => [s, ...(s.children ?? [])]) : []
  return (
    <div className="sp-set-page">
      <div className="sp-set-crumbs">
        {!isTv && (
          <button type="button" data-nav data-pill onClick={up} className="sp-set-back">
            <ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}
          </button>
        )}
        {isTv && <span className="sp-eyebrow">{group?.title}</span>}
      </div>
      <header className="sp-set-head m-rise">
        <span aria-hidden className="sp-set-ico sp-set-ico-lg"><section.icon /></span>
        <div className="min-w-0">
          <h2 className="sp-page-title">{section.title}</h2>
          <p className="mt-1 text-base text-muted-foreground">{section.description}</p>
        </div>
      </header>
      {siblings.length > 1 && (
        <nav data-nav-group="memory" aria-label={group?.title} className="rail no-scrollbar sp-set-strip">
          <Glide />
          {siblings.map((s) => (
            <button key={s.key} type="button" data-nav data-pill aria-current={s.key === section.key ? "page" : undefined} onClick={() => select(s.key)} className="sp-set-chip">
              <s.icon aria-hidden className="size-4" />{s.title}
            </button>
          ))}
        </nav>
      )}
      <div className="sp-set-body"><SettingsOutlet /></div>
    </div>
  )
}
