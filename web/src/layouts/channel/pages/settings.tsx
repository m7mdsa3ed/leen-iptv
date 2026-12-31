import { useEffect, useRef, useState } from "react"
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
type GroupKey = Groups[number]["key"]
const flat = (g?: Groups[number]) => (g ? g.sections.flatMap((s) => [s, ...(s.children ?? [])]) : [])

/**
 * Channel settings: a set-top box menu. Three columns: the menu groups (numbered, like a box's MENU 1-5), the sections of the lit group,
 * then the open section (`SettingsOutlet`). Focusing a group lights it (TV) / clicking it does (pointer); a section is the route
 * (`#/settings/<sec>`, replaced). Back: a child section -> its parent -> the menu (focus returns to its row) -> out of Settings.
 * Phones: one level at a time (groups, then sections, then the section full screen with a Back crumb).
 */
export default function Settings() {
  const t = useT()
  const mobile = useMode() === "mobile"
  const { groups, open, section, select, close, parent } = useSettingsNav()
  const replace = useRoute((s) => s.replace)
  const toMenu = () => replace("settings")
  const [lit, setLit] = useState<GroupKey>(open ? section.group : groups[0].key)
  useEffect(() => { if (open) setLit(section.group) }, [open, section.group])
  const [inGroup, setInGroup] = useState(false) // phones: the sections list of the lit group is showing
  useBackStep(open !== null, parent ? close : toMenu)
  useBackStep(mobile && open === null && inGroup, () => setInGroup(false))

  // the route is replaced, not pushed, so the page stays mounted: move focus ourselves (into a section = its first control; back = its menu row)
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return
      const target = open === null ? root.querySelector<HTMLElement>(`[data-sec="${prev}"]`) : root.querySelector<HTMLElement>(".ch-set-out [data-nav]")
      target?.focus({ preventScroll: open === null })
      if (open !== null) { const o = root.querySelector<HTMLElement>(".ch-set-out"); if (o) o.scrollTop = 0 }
    }))
  }, [open])

  const group = groups.find((g) => g.key === lit) ?? groups[0]
  const pickGroup = (k: GroupKey) => { setLit(k); if (mobile) setInGroup(true) }
  const menu = <Menu groups={groups} lit={lit} open={open} onLight={(k) => isTv && setLit(k)} onPick={pickGroup} select={select} />
  const sections = <Sections group={group} open={open} select={select} />

  return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className={cn("ch-set", mobile && "under-top under-bottom overflow-y-auto")}>
        {mobile ? (
          open !== null ? <Page section={section} parent={parent} up={parent ? close : toMenu} />
            : inGroup ? <div className="m-rise"><button type="button" data-nav data-pill onClick={() => setInGroup(false)} className="ch-set-back"><ArrowLeft aria-hidden className="rtl-flip size-4" />{t("gtv.settings.title")}</button>{sections}</div>
              : menu
        ) : (<>
          {menu}
          {sections}
          <div className="ch-set-out under-bottom">
            {open !== null ? <Page section={section} parent={parent} up={parent ? close : toMenu} /> : <Idle group={group} />}
          </div>
        </>)}
      </div>
    </Shell>
  )
}

/** Column 1: the account, then the numbered menu groups. */
function Menu({ groups, lit, open, onLight, onPick, select }: { groups: Groups; lit: GroupKey; open: string | null; onLight: (k: GroupKey) => void; onPick: (k: GroupKey) => void; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  return (
    <nav aria-label={t("gtv.settings.title")} data-nav-group="memory" className="ch-set-col ch-set-menu">
      <div className="ch-label ch-set-colhead">{t("ch.settings.menu")}</div>
      {p && (
        <button type="button" data-nav data-pill data-sec="account" aria-current={open === "account" ? "page" : undefined} onClick={() => select("account")} className="ch-set-me">
          <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-10 text-base" />
          <span className="min-w-0 flex-1"><span dir="auto" className="block truncate font-semibold">{p.name}</span><span className="block truncate text-sm text-muted-foreground">{email || t("gtv.settings.signIn")}</span></span>
        </button>
      )}
      {groups.map((g, n) => (
        <button key={g.key} type="button" data-nav data-pill data-autofocus={n === 0 && !open ? "" : undefined} aria-pressed={g.key === lit} onFocus={() => onLight(g.key)} onClick={() => onPick(g.key)} className="ch-set-item">
          <span dir="ltr" className="ch-led ch-led-sm">{fmt.digits(n + 1)}</span>
          <span className="min-w-0 flex-1 truncate">{g.title}</span>
          <ChevronRight aria-hidden className="rtl-flip size-4 opacity-60" />
        </button>
      ))}
    </nav>
  )
}

/** Column 2: the sections of the lit group (children indented under their parent). */
function Sections({ group, open, select }: { group: Groups[number]; open: string | null; select: (k: SectionDef["key"]) => void }) {
  const list = flat(group).filter((s) => s.key !== "account")
  return (
    <nav aria-label={group.title} data-nav-group="memory" className="ch-set-col ch-set-secs" key={group.key}>
      <div className="ch-label ch-set-colhead">{group.title}</div>
      {list.map((s) => (
        <button key={s.key} type="button" data-nav data-pill data-sec={s.key} aria-current={s.key === open ? "page" : undefined} onClick={() => select(s.key)} className={cn("ch-set-item", s.parent && "ch-set-child")}>
          <s.icon aria-hidden className="size-5 shrink-0 opacity-80" />
          <span className="min-w-0 flex-1"><span className="block truncate">{s.title}</span><span className="ch-set-desc">{s.description}</span></span>
        </button>
      ))}
    </nav>
  )
}

/** Column 3 with nothing open: what the lit group holds. */
function Idle({ group }: { group: Groups[number] }) {
  const t = useT()
  return (
    <div className="ch-set-idle m-fade" key={group.key}>
      <span className="ch-eyebrow">{t("ch.settings.group")}</span>
      <h2 className="ch-title">{group.title}</h2>
      <ul className="mt-4 space-y-2">{flat(group).map((s) => <li key={s.key} className="flex items-start gap-3"><s.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-blue" /><span><span className="block font-semibold">{s.title}</span><span className="block text-sm text-muted-foreground">{s.description}</span></span></li>)}</ul>
      <p className="ch-muted mt-6 text-sm">{t("ch.settings.hint")}</p>
    </div>
  )
}

/** The open section: crumb (Back on pointer devices), title + description, the section itself. */
function Page({ section, parent, up }: { section: SectionDef; parent: SectionDef | null; up: () => void }) {
  const t = useT()
  return (
    <div className="ch-set-page m-fade" key={section.key}>
      {!isTv && <button type="button" data-nav data-pill onClick={up} className="ch-set-back"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}</button>}
      <header className="ch-set-head">
        <span aria-hidden className="ch-set-ico"><section.icon /></span>
        <div className="min-w-0"><h2 className="ch-title">{section.title}</h2><p className="mt-1 text-sm text-muted-foreground">{section.description}</p></div>
      </header>
      <div className="ch-set-body"><SettingsOutlet /></div>
    </div>
  )
}
