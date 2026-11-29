import { memo, useEffect, useMemo, type ReactNode } from "react"
import { ArrowLeft, Check, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Art, Pill, RoundButton, useStaged } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { wantMeta } from "@/lib/meta/queue"
import { closePalette, usePalette } from "@/components/tv/search-palette"
import { useProfile } from "@/lib/store"
import { useRoute } from "@/lib/nav"
import { isTv } from "@/lib/device"
import { useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"
import { canShow, groupAllowed } from "./safe"

const NONE: string[] = []

/** The shared search palette lists the whole catalog (no kid filter): under Kids it is closed whenever a keyboard shortcut opens it. */
export function useNoPalette() {
  useEffect(() => { if (usePalette.getState().open) closePalette(); return usePalette.subscribe((s) => { if (s.open) closePalette() }) }, [])
}

/** What this profile may see under Kids: show(item) = not in a locked category and no adult words; group(kind, name) = a category chip / page may show. */
export function useKidFilter() {
  const locked = useProfile()?.locked ?? NONE
  return useMemo(() => ({ locked, show: (i: Item) => canShow(i, locked), group: (k: Kind, g: string) => groupAllowed(locked, k, g) }), [locked])
}

/** One big rounded tile: the artwork in a thick soft frame, the name under it. poster = 2:3 (movies, shows), wide = 16:9 (channels: the logo centred, continue watching: the backdrop). */
export const Tile = memo(function Tile({ item, wide, pct, sub, fluid, onOpen }: { item: Item; wide?: boolean; pct?: number; sub?: string; fluid?: boolean; onOpen: (i: Item) => void }) {
  useEffect(() => wantMeta(item), [item])
  return (
    <button type="button" data-nav data-card data-id={item.id} onClick={() => onOpen(item)} className={cn("kd-tile", wide ? "kd-tile-wide" : "kd-tile-poster", fluid && "kd-fluid")}>
      <span data-tilewrap className="kd-frame">
        <Art item={item} variant={wide ? "wide" : "poster"} data-tile className="rounded-[inherit]">
          {pct ? <span dir="ltr" aria-hidden className="kd-tile-bar"><span style={{ width: `${Math.min(100, pct)}%` }} /></span> : null}
        </Art>
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </span>
      <span dir="auto" className="kd-tile-name">{item.name}</span>
      {sub && <span dir="auto" className="kd-tile-sub">{sub}</span>}
    </button>
  )
})

/** A home / detail row: a big rounded heading with a coloured dot, then a .rail of tiles. */
export function Row({ title, tone = "sky", children }: { title: string; tone?: Tone; children: ReactNode }) {
  const staged = useStaged(children)
  return (
    <section className="kd-row -ms-[var(--gs)] -me-[var(--gx)]">
      <h2 data-tone={tone} className="kd-row-head ps-[var(--gs)] pe-[var(--gx)]"><span aria-hidden className="kd-dot" />{title}</h2>
      <div data-nav-group className="rail rail-in !mx-0 kd-rail">{staged}</div>
    </section>
  )
}
export type Tone = "sky" | "sun" | "grass" | "coral"
export const TONES: Tone[] = ["sky", "sun", "grass", "coral"]

/** Page head: an optional Back (pointer devices; the remote has its own), a big title and one friendly line. */
export function Head({ title, line, tone = "sky", back }: { title?: string; line?: string; tone?: Tone; back?: () => void }) {
  const t = useT()
  if (!title) return back && !isTv ? <div className="kd-head"><RoundButton label={t("common.back")} onClick={back} className="kd-round"><ArrowLeft className="rtl-flip" /></RoundButton></div> : null
  return <HeadFull title={title} line={line} tone={tone} back={back} />
}
function HeadFull({ title, line, tone, back }: { title: string; line?: string; tone: Tone; back?: () => void }) {
  const t = useT()
  return (
    <div data-tone={tone} className="kd-head m-rise">
      {back && !isTv && <RoundButton label={t("common.back")} onClick={back} className="kd-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <div className="min-w-0">
        <h1 dir="auto" className="kd-title">{title}</h1>
        {line && <p dir="auto" className="kd-line">{line}</p>}
      </div>
    </div>
  )
}

/** Big category buttons in one wrapping row (no menus): the current one is filled. */
export function Chips({ items, active, label, onPick }: { items: { key: string; label: string }[]; active: string; label: string; onPick: (k: string) => void }) {
  if (items.length < 2) return null
  return (
    <div role="group" aria-label={label} data-nav-group="memory" className="kd-chips no-scrollbar">
      {items.map((c, i) => (
        <button key={c.key} type="button" data-nav data-pill data-tone={TONES[i % TONES.length]} aria-pressed={c.key === active} onClick={() => onPick(c.key)} className="kd-chip">
          {c.key === active && <Check aria-hidden className="size-5" />}<span dir="auto" className="truncate">{c.label}</span>
        </button>
      ))}
    </div>
  )
}

/** A friendly empty / not-allowed card in the middle of the page. */
export function Note({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div role="status" className="kd-note m-pop">
      <span aria-hidden className="kd-note-ico">{icon ?? <ShieldCheck />}</span>
      <h2 dir="auto" className="kd-note-title">{title}</h2>
      {text && <p dir="auto" className="kd-note-text">{text}</p>}
      {action}
    </div>
  )
}

/** A page this profile may not open (a locked category, an adult title reached by a link or the remote): explain and offer Back. */
export function NotForKids({ page, title }: { page: string; title?: string }) {
  const t = useT()
  const back = useRoute((s) => s.back)
  return (
    <Shell page={page} title={title ?? t("kd.blocked.title")} sub>
      <div className="grid h-full place-items-center">
        <Note title={t("kd.blocked.title")} text={t("kd.blocked.text")} action={<Pill variant="primary" data-autofocus="" onClick={back} className="kd-big">{t("common.back")}</Pill>} />
      </div>
    </Shell>
  )
}
