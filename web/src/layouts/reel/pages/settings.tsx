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
const two = (n: number) => fmt.digits(String(n).padStart(2, "0"))
const flat = (g: Groups[number]) => g.sections.flatMap((s) => [s, ...(s.children ?? [])])

/**
 * Reel settings = reels on a shelf. Desktop / TV: one line of reels (the groups: Account, Library, Watching, Display, System, numbered), under it
 * the frames of the current reel (its sections and child sections), then the open section. Picking a reel opens its first section; picking a frame
 * only swaps the outlet. Back: a child section -> its parent, then from the section to its frame (the page's [data-nav-home]), then out.
 * Without a section in the URL the first one shows. Phones: the reels as a list (Back: child -> parent -> list -> out).
 */
export default function Settings() {
  const t = useT()
  const { groups, open, key, section, select, close, parent } = useSettingsNav()
  const mobile = useMode() === "mobile"
  const replace = useRoute((s) => s.replace)
  const toIndex = () => replace("settings")
  useBackStep(mobile ? open !== null : !!parent, () => (parent ? close() : toIndex()))
  const ref = useRef<HTMLDivElement>(null)
  const was = useRef(open)
  // the route is replaced, not pushed (the page stays mounted): phones move focus into the section / back to its row themselves
  useEffect(() => {
    if (was.current === open) return
    const prev = was.current
    was.current = open
    if (!mobile) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const root = ref.current
      if (!root || document.querySelector("[data-modal]")) return
      const target = open === null ? root.querySelector<HTMLElement>(`[data-sec="${prev}"]`) : root.querySelector<HTMLElement>(".rl-set-out [data-nav]") ?? root.querySelector<HTMLElement>("[data-nav]")
      target?.focus({ preventScroll: open === null })
      if (open === null) target?.scrollIntoView({ block: "center" })
      else root.scrollTop = 0
    }))
  }, [open, mobile])

  if (mobile) return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {open === null ? <List groups={groups} select={select} /> : (
          <div key={section.key} className="rl-set-out m-fade">
            <button type="button" data-nav data-pill onClick={parent ? close : toIndex} className="rl-crumb"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}</button>
            <SectionHead s={section} />
            <SettingsOutlet />
          </div>
        )}
      </div>
    </Shell>
  )

  const gi = Math.max(0, groups.findIndex((g) => g.key === section.group))
  const group = groups[gi]
  const frames = group ? flat(group) : []
  return (
    <Shell page="settings" title={section.title}>
      <div ref={ref} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        <div className="rl-set">
          <Me current={key} select={select} />
          <nav aria-label={t("gtv.settings.title")} data-nav-group="memory" className="rl-reels rail no-scrollbar">
            {groups.map((g, n) => {
              const first = flat(g)[0]
              if (!first) return null
              const on = n === gi
              return (
                <button key={g.key} type="button" data-nav data-pill aria-current={on ? "true" : undefined} onClick={() => !on && select(first.key)} className="rl-reel">
                  <span aria-hidden dir="ltr" className="rl-reel-n">{two(n + 1)}</span>
                  <span className="truncate">{g.title}</span>
                </button>
              )
            })}
          </nav>
          {frames.length > 1 && (
            <nav aria-label={group?.title} data-nav-group="memory" className="rl-frames rail no-scrollbar">
              {frames.map((s, n) => {
                const on = s.key === key
                return (
                  <button key={s.key} type="button" data-nav data-pill data-sec={s.key} data-nav-home={on ? "" : undefined} data-autofocus={on ? "" : undefined} aria-current={on ? "page" : undefined} onClick={() => select(s.key)} className="rl-frame-chip">
                    <span aria-hidden dir="ltr" className="rl-tab-n">{two(gi + 1)}.{fmt.digits(n + 1)}</span>
                    <s.icon aria-hidden className="size-4 shrink-0" />{s.title}
                  </button>
                )
              })}
            </nav>
          )}
          <div key={section.key} className="rl-set-out m-fade">
            {parent && !isTv && <button type="button" data-nav data-pill onClick={close} className="rl-crumb"><ArrowLeft aria-hidden className="rtl-flip size-4" />{parent.title}</button>}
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
    <header className="rl-set-head">
      <span aria-hidden className="rl-set-ico"><s.icon /></span>
      <div className="min-w-0"><h2 className="rl-head-title">{s.title}</h2><p className="mt-1 text-base text-muted-foreground">{s.description}</p></div>
    </header>
  )
}

/** Who is signed in (opens Account). Desktop / TV it sits above the reels, phones at the top of the list. */
function Me({ current, select }: { current: string | null; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const p = useProfile()
  const email = useSync().session?.email
  if (!p) return null
  return (
    <button type="button" data-nav data-pill data-sec="account" aria-current={current === "account" ? "page" : undefined} data-autofocus={current === null || current === "account" ? "" : undefined} onClick={() => select("account")} className="rl-set-me">
      <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="rl-set-avatar" />
      <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-lg font-semibold">{p.name}</span><span className="block truncate text-sm text-muted-foreground">{email || t("gtv.settings.signIn")}</span></span>
      <ChevronRight aria-hidden className="rtl-flip size-5 shrink-0 opacity-50" />
    </button>
  )
}

/** Phones: the reels as numbered groups of rows. */
function List({ groups, select }: { groups: Groups; select: (k: SectionDef["key"]) => void }) {
  return (
    <div className="rl-set m-rise">
      <Me current={null} select={select} />
      {groups.map((g, gi) => {
        const list = flat(g).filter((s) => s.key !== "account")
        if (!list.length) return null
        return (
          <section key={g.key} aria-label={g.title} className="rl-set-group">
            <h3 className="rl-set-gtitle"><span aria-hidden dir="ltr" className="rl-reel-n">{two(gi + 1)}</span>{g.title}</h3>
            <div data-nav-group className="rl-set-rows">
              {list.map((s) => (
                <button key={s.key} type="button" data-nav data-pill data-sec={s.key} onClick={() => select(s.key)} className="rl-set-row">
                  <span aria-hidden className="rl-set-ico rl-set-ico-sm"><s.icon /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.title}</span><span className="block truncate text-sm text-muted-foreground">{s.description}</span></span>
                  <ChevronRight aria-hidden className="rtl-flip size-4 shrink-0 opacity-50" />
                </button>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
