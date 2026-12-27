import { useEffect, useRef } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { isTv } from "@/lib/device"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { useT } from "@/lib/i18n"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"
import { Gate, useGrownUp } from "../gate"
import { TONES } from "../parts"

/**
 * Kids settings = the grown-ups' corner. Nothing shows until the gate is passed (the profile's PIN, else the times-table question);
 * Cancel / Back leaves. Then two levels: a board of big section tiles per group (every section of `SECTIONS`), and a section page
 * (Back crumb, title, `SettingsOutlet`). Back: child section -> parent -> board -> out. Leaving the layout (Display > Layout) lives in here, so it is gated too.
 */
export default function Settings() {
  const t = useT()
  const gate = useGrownUp()
  const N = useSettingsNav()
  const { open, section, parent, select, close, groups } = N
  const replace = useRoute((s) => s.replace)
  const reset = useRoute((s) => s.reset)
  const toBoard = () => replace("settings")
  const leave = () => { if (!useRoute.getState().back()) reset(startPage()) }
  useBackStep(gate.ok && open !== null, parent ? close : toBoard)
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(open)
  const from = useRef<string | null>(null)
  // the route is replaced, not pushed: the page stays mounted, so move focus ourselves (into a section = its first control; back = the tile it came from)
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return
      const target = open === null ? root.querySelector<HTMLElement>(`[data-sec="${from.current ?? prev}"]`) : root.querySelector<HTMLElement>(".kd-set-body [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      if (open !== null && prev === null) from.current = open
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
      else root.scrollTop = 0
    }))
  }, [open])
  // just passed the gate: land on the first control of what is now shown
  useEffect(() => {
    if (!gate.ok) return
    requestAnimationFrame(() => requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(open === null ? "[data-sec]" : ".kd-set-body [data-nav]")?.focus({ preventScroll: true })))
  }, [gate.ok]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Shell page="settings" title={!gate.ok ? t("kd.shell.grownUps") : open ? section.title : t("kd.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-10">
        {!gate.ok ? <div className="grid min-h-full place-items-center py-6"><Gate onPass={gate.pass} onCancel={leave} /></div>
          : open === null ? <Board groups={groups} select={select} />
          : <Page key={section.key} groups={groups} section={section} parent={parent} select={select} up={parent ? close : toBoard} />}
      </div>
    </Shell>
  )
}

type Groups = ReturnType<typeof useSettingsNav>["groups"]

function Board({ groups, select }: { groups: Groups; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  return (
    <div className="kd-set-board m-rise">
      <div data-tone="sun" className="kd-head"><div><h1 className="kd-title">{t("kd.settings.title")}</h1><p className="kd-line">{t("kd.settings.line")}</p></div></div>
      {groups.map((g, gi) => {
        const list = g.sections.flatMap((s) => [s, ...(s.children ?? [])])
        if (!list.length) return null
        return (
          <section key={g.key} aria-label={g.title} className="kd-set-group">
            <h2 data-tone={TONES[gi % TONES.length]} className="kd-row-head"><span aria-hidden className="kd-dot" />{g.title}</h2>
            <div data-nav-group className="kd-set-tiles">
              {list.map((s) => (
                <button key={s.key} type="button" data-nav data-pill data-tone={TONES[gi % TONES.length]} data-sec={s.key} onClick={() => select(s.key)} className="kd-set-tile">
                  <span aria-hidden className="kd-blob"><s.icon /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate kd-set-name">{s.title}</span><span className="kd-set-desc">{s.description}</span></span>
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
  const gi = Math.max(0, groups.findIndex((g) => g.key === section.group))
  const children = (parent ?? section).children ?? []
  return (
    <div className="kd-set-page">
      {!isTv && <button type="button" data-nav data-pill onClick={up} className="kd-crumb"><ArrowLeft aria-hidden className="rtl-flip size-5" />{parent ? parent.title : t("kd.settings.title")}</button>}
      <header data-tone={TONES[gi % TONES.length]} className="kd-set-head m-rise">
        <span aria-hidden className="kd-blob kd-blob-lg"><section.icon /></span>
        <div className="min-w-0"><h1 className="kd-title">{section.title}</h1><p className="kd-line">{section.description}</p></div>
      </header>
      {children.length > 0 && (
        <nav aria-label={(parent ?? section).title} data-nav-group="memory" className="kd-chips no-scrollbar">
          {[parent ?? section, ...children].map((s) => (
            <button key={s.key} type="button" data-nav data-pill aria-current={s.key === section.key ? "page" : undefined} aria-pressed={s.key === section.key} onClick={() => select(s.key)} className="kd-chip"><s.icon aria-hidden className="size-5" />{s.title}</button>
          ))}
        </nav>
      )}
      <div className="kd-set-body"><SettingsOutlet /></div>
    </div>
  )
}
