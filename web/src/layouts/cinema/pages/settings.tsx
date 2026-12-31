import { useEffect, useRef } from "react"
import { ArrowLeft, ChevronRight } from "lucide-react"
import { Avatar } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { isTv, useMode } from "@/lib/device"
import { useBackStep, useRoute } from "@/lib/nav"
import { useProfile } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { fmt, useT } from "@/lib/i18n"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"

type Groups = ReturnType<typeof useSettingsNav>["groups"]
const num = (n: number) => fmt.digits(String(n).padStart(2, "0"))
/** Every section in reading order (children after their parent), numbered once for the whole book, so a section keeps its number on its own page. */
const book = (groups: Groups) => groups.flatMap((g) => g.sections.flatMap((s) => [s, ...(s.children ?? [])]))

/**
 * Cinema settings (cinema.css "Settings"): a book. `#/settings` is its table of contents: who is signed in, then one chapter per group with its
 * sections as numbered entries (number, title, a dotted leader, what is inside). `#/settings/<sec>` is a chapter page: a running head
 * (Back to Contents / the parent, the group), the section number in gold italic and the title in serif, the other sections of the chapter as
 * a strip, then the section itself (SettingsOutlet; its cards and rows are re-dressed by cinema.css). Back: child -> parent -> contents -> out.
 */
export default function Settings() {
  const t = useT()
  const { groups, open, section, select, close, parent } = useSettingsNav()
  const replace = useRoute((s) => s.replace)
  const toHub = () => replace("settings")
  useBackStep(open !== null, parent ? close : toHub)
  // the route is replaced, not pushed, so the page stays mounted: move focus ourselves. Into a section = its first control; back to contents = the entry it came from.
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
        : root.querySelector<HTMLElement>(".cn-set-body [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      if (open !== null && prev === null) from.current = open
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
      else root.scrollTop = 0
    }))
  }, [open])
  return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {open === null ? <Contents groups={groups} select={select} /> : <Chapter key={section.key} groups={groups} section={section} parent={parent} select={select} up={parent ? close : toHub} />}
      </div>
    </Shell>
  )
}

function Contents({ groups, select }: { groups: Groups; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  const tv = useMode() === "tv"
  const all = book(groups)
  return (
    <div className="cn-toc m-rise">
      <div className="cn-page-head">
        <span className="cn-kicker">{t("cn.settings.kicker")}</span>
        <h2 className="cn-page-title cn-page-title-show">{t("gtv.settings.title")}</h2>
      </div>
      {p && (
        <button type="button" data-nav data-pill data-autofocus="" data-sec="account" onClick={() => select("account")} className="cn-toc-me">
          <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className={tv ? "size-16 text-2xl" : "size-14 text-xl"} />
          <span className="min-w-0 flex-1">
            <span className="cn-label block">{t("cn.settings.signedIn")}</span>
            <span dir="auto" className="block truncate font-[family-name:var(--cn-serif)] text-2xl">{p.name}</span>
            <span className="block truncate text-sm text-muted-foreground">{email || t("gtv.settings.signIn")}</span>
          </span>
          <ChevronRight aria-hidden className="rtl-flip size-5 shrink-0 text-muted-foreground" />
        </button>
      )}
      <div className="cn-toc-cols">
        {groups.map((g, gi) => {
          const list = g.sections.flatMap((s) => [s, ...(s.children ?? [])]).filter((s) => s.key !== "account")
          if (!list.length) return null
          return (
            <section key={g.key} className="cn-toc-group" aria-label={g.title}>
              <h3 className="cn-toc-chapter"><span aria-hidden className="cn-toc-roman">{t("cn.settings.chapter", { n: fmt.number(gi + 1) })}</span>{g.title}</h3>
              <div data-nav-group className="cn-toc-list">
                {list.map((s) => (
                  <button key={s.key} type="button" data-nav data-pill data-sec={s.key} onClick={() => select(s.key)} className="cn-toc-item">
                    <span aria-hidden className="cn-toc-n">{num(all.indexOf(s) + 1)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="cn-toc-line"><span className="cn-toc-t">{s.title}</span><span aria-hidden className="cn-toc-dots" /><s.icon aria-hidden className="size-4 shrink-0 opacity-60" /></span>
                      <span className="cn-toc-desc">{s.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function Chapter({ groups, section, parent, select, up }: { groups: Groups; section: SectionDef; parent: SectionDef | null; select: (k: SectionDef["key"]) => void; up: () => void }) {
  const t = useT()
  const group = groups.find((g) => g.key === section.group)
  const siblings = group ? group.sections.flatMap((s) => [s, ...(s.children ?? [])]) : []
  const n = book(groups).indexOf(section) + 1
  return (
    <div className="cn-set-page">
      <div className="cn-set-crumbs">
        {!isTv && (
          <button type="button" data-nav data-pill onClick={up} className="cn-set-back">
            <ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("cn.settings.contents")}
          </button>
        )}
        <span className="cn-label !mb-0">{group?.title}</span>
      </div>
      <header className="cn-set-head m-rise">
        {n > 0 && <span aria-hidden className="cn-set-n">{num(n)}</span>}
        <div className="min-w-0">
          <h2 className="cn-page-title cn-page-title-show">{section.title}</h2>
          <p className="mt-1 text-base text-muted-foreground">{section.description}</p>
        </div>
      </header>
      {siblings.length > 1 && (
        <nav data-nav-group="memory" aria-label={group?.title} className="rail no-scrollbar cn-set-strip">
          {siblings.map((s) => (
            <button key={s.key} type="button" data-nav data-pill aria-current={s.key === section.key ? "page" : undefined} onClick={() => select(s.key)} className="cn-tab">{s.title}</button>
          ))}
        </nav>
      )}
      <div className="cn-set-body"><SettingsOutlet /></div>
    </div>
  )
}
