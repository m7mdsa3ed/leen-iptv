import { useEffect, useLayoutEffect, useRef } from "react"
import { ArrowLeft, UserRound } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { Glide } from "@/components/tv/glide"
import { isTv } from "@/lib/device"
import { playShared, takeShared } from "@/lib/morph"
import { useBackStep, useRoute } from "@/lib/nav"
import { useSync } from "@/lib/sync"
import { useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useSettingsNav, type SectionDef } from "@/settings/sections"
import { SettingsOutlet } from "@/settings/outlet"

/**
 * Spotlight settings, after the TV app's (tv/crates/leen/src/screens/settings.rs; screens.css "Settings hub"). No sidebar: two levels.
 * 1. The hub (`#/settings`): who is signed in, then one grid of section tiles per group (icon, title, one line of what is inside).
 * 2. A section (`#/settings/<sec>`) is a full page: Back + the group name, the icon, title and description, a strip of the other sections of
 *    the same group (jump sideways without going up), then the section itself. Back: a page under a section -> the section -> the hub -> out of Settings.
 * A tile's icon and title travel into the page's head and back (lib/morph.ts, [data-share]).
 */
export default function Settings() {
  const t = useT()
  const { groups, open, section, select, close, parent } = useSettingsNav()
  const replace = useRoute((s) => s.replace)
  const ref = useRef<HTMLDivElement>(null)
  const hubAt = useRef(0) // where the hub was scrolled to
  const leave = (go: () => void) => { if (open === null) hubAt.current = ref.current?.scrollTop ?? 0; takeShared(ref.current); go() }
  const pick = (k: SectionDef["key"]) => leave(() => select(k))
  const up = () => leave(parent ? close : () => replace("settings"))
  useBackStep(open !== null, up) // a section is a level of its own: Back goes up one, never straight out of Settings
  // the route is replaced, not pushed, so the page stays mounted: move focus ourselves. Into a section = its first control; back to the hub = the tile it came from.
  const from = useRef<string | null>(null)
  const was = useRef(open)
  useLayoutEffect(() => {
    if (was.current === open) return
    if (ref.current) ref.current.scrollTop = open === null ? hubAt.current : 0
    playShared(ref.current)
  }, [open])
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
      target?.focus({ preventScroll: true })
      if (open === null) target?.scrollIntoView({ block: "nearest" })
    }))
  }, [open])
  return (
    <Shell page="settings" title={open ? section.title : t("gtv.settings.title")}>
      {/* subtitles: the preview band covers the foot of the screen, so the focused row stops above it */}
      <div ref={ref} style={open === "subtitles" ? { scrollPaddingBottom: "14rem" } : undefined} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto overflow-x-hidden ps-[var(--gs)] pe-[var(--gx)]">
        {open === null ? <Hub groups={groups} select={pick} /> : <Page key={section.key} groups={groups} section={section} parent={parent} select={pick} up={up} />}
      </div>
    </Shell>
  )
}

type Groups = ReturnType<typeof useSettingsNav>["groups"]

/** The first letter of each of the first two words, as the TV app's (ui.rs `initials`). */
const initials = (s: string) => s.split(/\s+/).map((w) => w.match(/[\p{L}\p{N}]/u)?.[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()

function Hub({ groups, select }: { groups: Groups; select: (k: SectionDef["key"]) => void }) {
  const t = useT()
  const email = useSync().session?.email
  return (
    <div className="sp-set-hub">
      <div className="sp-page-head"><h2 className="sp-page-title">{t("gtv.settings.title")}</h2></div>
      <button type="button" data-nav data-pill data-autofocus="" data-sec="account" onClick={() => select("account")} className="sp-set-me">
        <span aria-hidden data-share="i:account" className={cn("sp-set-ico", email && "rounded-full text-xl font-bold")}>{email ? initials(email) : <UserRound />}</span>
        <span className="min-w-0 flex-1">
          <span className="sp-set-name"><span dir="auto" data-share="t:account" data-share-text="" className="inline-block">{email || t("gtv.settings.guest")}</span></span>
          <span className="sp-set-desc">{email ? t("settings.sec.account") : t("sp.settings.signIn")}</span>
        </span>
      </button>
      {groups.map((g) => {
        const list = g.sections.filter((s) => s.key !== "account")
        if (!list.length) return null
        return (
          <section key={g.key} className="sp-set-group" aria-label={g.title}>
            <h3 className="sp-set-group-title">{g.title}</h3>
            <div data-nav-group className="sp-set-tiles">
              {list.map((s) => (
                <button key={s.key} type="button" data-nav data-pill data-sec={s.key} onClick={() => select(s.key)} className="sp-set-tile">
                  <span aria-hidden data-share={`i:${s.key}`} className="sp-set-ico"><s.icon /></span>
                  <span className="min-w-0 flex-1">
                    <span className="sp-set-name"><span data-share={`t:${s.key}`} data-share-text="" className="inline-block">{s.title}</span></span>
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
  const siblings = !parent && group ? group.sections : []
  return (
    <div className="sp-set-page" data-page={section.key}>
      <div className="sp-set-crumbs">
        {!isTv && (
          <button type="button" data-nav data-pill onClick={up} className="sp-set-back">
            <ArrowLeft aria-hidden className="rtl-flip size-4" />{parent ? parent.title : t("gtv.settings.title")}
          </button>
        )}

      </div>
      <header className="sp-set-head">
        <span aria-hidden data-share={`i:${section.key}`} className="sp-set-ico sp-set-ico-lg"><section.icon /></span>
        <div className="min-w-0">
          <span className="sp-set-caption">{group?.title}</span>
          <h2 className="sp-set-title"><span data-share={`t:${section.key}`} data-share-text="" className="inline-block">{section.title}</span></h2>
          <p className="sp-set-desc">{section.description}</p>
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
      <div className="sp-set-body m-rise"><SettingsOutlet /></div>
    </div>
  )
}
