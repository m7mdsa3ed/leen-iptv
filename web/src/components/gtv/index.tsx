import { Children, memo, useEffect, useMemo, useState } from "react"
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode, SyntheticEvent, WheelEvent } from "react"
import { Bird, Cat, ChevronRight, Crown, Dog, Gamepad2, Ghost, Heart, Info, Lock, Music, Play, Popcorn, Rocket, Star, Sun, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { useApp } from "@/lib/store"
import { fmt, useT } from "@/lib/i18n"
import { isTv } from "@/lib/device"
import { Logo } from "@/components/tv/ui"
import { useItemMenu } from "@/components/tv/card-menu"
import { SourceBadge } from "@/components/source/SourceBadge"
import type { Item } from "@/lib/types"
import { wantMeta } from "@/lib/meta/queue"

type Btn = ButtonHTMLAttributes<HTMLButtonElement>

export const SectionTitle = ({ children, className }: { children: ReactNode; className?: string }) => (
  <h2 className={cn("text-2xl font-medium tracking-tight text-foreground", className)}>{children}</h2>
)

// mouse wheel scrolls a rail sideways (desktop only; TV/mobile have no wheel)
const wheel = (e: WheelEvent<HTMLDivElement>) => {
  const el = e.currentTarget
  if (document.documentElement.dataset.mode !== "desktop" || e.deltaX || el.scrollWidth <= el.clientWidth) return
  el.scrollLeft += document.documentElement.dir === "rtl" ? -e.deltaY : e.deltaY // scrollLeft is negative in RTL
}

/** Title over a horizontally scrolling row. Children are Cards (or anything shrink-0). Bleeds to the screen edges. */
export const Rail = ({ title, children, className, onSeeAll }: { title?: ReactNode; children: ReactNode; className?: string; onSeeAll?: () => void }) => <RailBody title={title} className={className} onSeeAll={onSeeAll}>{children}</RailBody>

const HEAD = 7
/** ponytail: on TV the first HEAD cards paint now, the rest ~250ms later (light first paint; D-pad reaches every card a moment after).
    No content-visibility: off-screen rails would have no layout boxes, so D-pad navigation could not find the rail above/below. Shared by every layout's Row/Rail. */
export function useStaged(children: ReactNode) {
  const kids = Children.toArray(children)
  const [all, setAll] = useState(!isTv || kids.length <= HEAD)
  useEffect(() => { if (all) return; const id = setTimeout(() => setAll(true), 250); return () => clearTimeout(id) }, [all])
  return all ? kids : kids.slice(0, HEAD) // both lists come from toArray (same keys): the first cards are not remounted, and so not stripped of focus, when the rest arrives
}
function RailBody({ title, children, className, onSeeAll }: { title?: ReactNode; children: ReactNode; className?: string; onSeeAll?: () => void }) {
  const t = useT()
  const staged = useStaged(children)
  return (
  <section className={cn("-ms-[var(--gs)] -me-[var(--gx)] mb-2", className)}>
    {title && onSeeAll ? (
      <div className="ps-[var(--gs)] pe-[var(--gx)]">
        <button data-nav data-pill onClick={onSeeAll} aria-label={t("common.seeAll", { title: typeof title === "string" ? title : "" })} className="-ms-3 mb-1 inline-flex items-center gap-1 rounded-full px-3 py-1 text-2xl font-medium tracking-tight text-foreground">
          {title}<ChevronRight className="rtl-flip size-6 text-muted-foreground" />
        </button>
      </div>
    ) : title ? <SectionTitle className="mb-1 ps-[var(--gs)] pe-[var(--gx)]">{title}</SectionTitle> : null}
    <div data-nav-group className="rail rail-in !mx-0" onWheel={wheel}>{staged}</div>
  </section>
  )
}

/** One item of the Classic layout's side navigation rail (layouts/classic shell): icon only while the rail is closed, icon + label once it opens (the label only fades,
    so it stays the accessible name). `badge` = a count or dot on the icon (status items). Look: "Side navigation rail" in layouts/classic/layout.css. */
export function RailItem({ label, current, home, badge, children, className, type = "button", ...p }: Btn & { label: string; current?: boolean; home?: boolean; badge?: ReactNode }) {
  return (
    <button data-nav data-pill data-nav-home={home ? "" : undefined} aria-current={current ? "page" : undefined} type={type} {...p} className={cn("gtv-rail-item", className)}>
      <span aria-hidden className="gtv-rail-ico">{children}{badge != null && badge !== false && <span className="gtv-rail-badge">{badge}</span>}</span>
      <span dir="auto" className="gtv-rail-label">{label}</span>
    </button>
  )
}

/** White pill = primary action. tonal = surface pill. ghost = text only. On TV every pill turns white when focused. */
export function Pill({ variant = "tonal", className, type = "button", ...p }: Btn & { variant?: "primary" | "tonal" | "ghost" }) {
  return (
    <button
      data-nav
      data-pill
      data-primary={variant === "primary" ? "" : undefined}
      type={type}
      {...p}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-6 py-2.5 text-base font-medium whitespace-nowrap disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
        variant === "primary" && "bg-foreground text-background",
        variant === "tonal" && "bg-surface-2 text-foreground",
        variant === "ghost" && "bg-transparent text-foreground/80",
        className,
      )}
    />
  )
}

/** Round icon button (44px min). Pass the icon as children; `label` is the aria-label. */
export function RoundButton({ label, active, className, type = "button", ...p }: Btn & { label: string; active?: boolean }) {
  return (
    <button
      data-nav
      data-pill
      data-round
      type={type}
      aria-label={label}
      {...p}
      className={cn(
        "grid size-12 min-h-11 min-w-11 shrink-0 place-items-center rounded-full [&_svg]:size-5",
        active ? "bg-surface-3 text-foreground" : "bg-surface-2 text-foreground",
        className,
      )}
    />
  )
}

/** The top bar's small icon button, the same height, shape and icon size as the status chips beside it (queue, sources, bell): 32 px (44 on TV) with a 14 px
    (16 on TV) icon. Use it for actions that live in that cluster; RoundButton is the full-size one (search, back, dialogs). */
export function ChipButton({ label, className, type = "button", children, ...p }: Btn & { label: string }) {
  return (
    <button
      data-nav
      data-pill
      data-round
      type={type}
      aria-label={label}
      title={label}
      {...p}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-surface-2 text-foreground size-8 [&_svg]:size-3.5 [html[data-mode=tv]_&]:size-11 [html[data-mode=tv]_&_svg]:size-4",
        className,
      )}
    >
      {children}
    </button>
  )
}

/** The icons a profile can have in place of its initial. The names are saved with the profile and shared with the TV app. */
const PROFILE_ICONS = new Map<string, LucideIcon>([["cat", Cat], ["dog", Dog], ["bird", Bird], ["ghost", Ghost], ["rocket", Rocket], ["star", Star], ["heart", Heart], ["crown", Crown], ["gamepad-2", Gamepad2], ["music", Music], ["popcorn", Popcorn], ["sun", Sun]])

/** A profile's face (not interactive; wrap in a button): its photo, else its icon on its colour, else its initial. Size via className, default size-10. */
export const Avatar = ({ name, color, photo, icon, className }: { name: string; color: string; photo?: string; icon?: string; className?: string }) => {
  const Icon = PROFILE_ICONS.get(icon ?? "")
  return (
    <div style={{ background: color }} className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-full font-medium text-white", className)}>
      {photo ? <img src={photo} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        // sized by the avatar's font size, like the initial; inline so that a layout's `svg` rules do not resize it
        : Icon ? <Icon aria-hidden style={{ width: "1.25em", height: "1.25em" }} />
        : (name.trim()[0] || "?").toUpperCase()}
    </div>
  )
}

/** "No icon" or one of the profile icons. A saved name this build does not know leaves all unchecked and stays until another is picked. */
export function IconPicker({ value, onChange, bare }: { value?: string; onChange: (icon?: string) => void; bare?: boolean /* under a caption of its own */ }) {
  const t = useT()
  const option = (name: string | undefined, label: string, children: ReactNode) => (
    <button key={name ?? ""} type="button" role="radio" aria-checked={value === name} aria-label={label} title={label} data-nav data-pill onClick={() => onChange(name)}
      className="grid h-11 min-w-11 shrink-0 place-items-center rounded-full border-2 border-transparent bg-surface-2 text-sm font-medium text-foreground aria-checked:border-accent-blue [&_svg]:size-5">
      {children}
    </button>
  )
  return (
    <div className="flex flex-col gap-1.5">
      {!bare && <span className="text-sm text-muted-foreground">{t("common.icon")}</span>}
      <div role="radiogroup" aria-label={t("common.icon")} data-nav-group className="flex flex-wrap gap-2">
        {option(undefined, t("common.icon.none"), <span className="px-3">{t("common.icon.none")}</span>)}
        {[...PROFILE_ICONS].map(([name, Icon]) => option(name, t(`common.icon.${name}`), <Icon aria-hidden />))}
      </div>
    </div>
  )
}

/** The two artwork shapes of the app, used by every card, skeleton and detail poster: poster = 2:3 (VOD), wide = 16:9 (live, continue watching, episodes). */
export type ArtVariant = "poster" | "wide"
export const RATIO: Record<ArtVariant, string> = { poster: "aspect-[2/3]", wide: "aspect-video" }
/** TMDB backdrops come as w1280 (panels: original): a card never needs more than w780. */
export const small = (u?: string) => u?.replace(/\/t\/p\/(w1280|original)\//, "/t/p/w780/")

/** One artwork frame. poster: the poster, cropped to 2:3. wide: a channel logo centred on a gradient (live), else the backdrop (16:9, cropped), else the poster whole.
    `w` = how wide it is painted, for one that is not a card (cards grow to fill a grid's columns, so theirs has some to spare).
    Children (badges, progress bars) are laid over it; extra props (data-tile ...) go to the frame. */
export function Art({ item, variant = "poster", w, className, children, ...rest }: { item: Item; variant?: ArtVariant; w?: number; className?: string; children?: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const live = item.kind === "live"
  const back = variant === "wide" && !live ? small(item.backdrop) : undefined
  const shown = useMemo(() => (back ? { ...item, logo: back, logoAlt: item.logo } : item), [item, back]) // stable object: Logo's effect deps and img key do not churn on re-render
  return (
    <div {...rest} className={cn("relative overflow-hidden bg-surface", RATIO[variant], live && "bg-gradient-to-br from-surface-3 to-surface", className)}>
      <Logo w={w ?? (variant === "wide" ? 288 : 190)} item={shown} className={cn("relative size-full", live ? "p-6" : variant === "wide" && !back ? "object-contain" : "object-cover")} />
      {children}
    </div>
  )
}

/** Rail card. wide = 16:9 (live, continue watching), poster = 2:3 (VOD). fluid = fill the parent width (grids) instead of the fixed rail width.
    onOpen gets the item (pass a stable page function, not a closure, so the memo holds). fav / locked / badge: page-computed flags; left undefined, the card reads the store itself. */
export const Card = memo(function Card({ item, variant = "poster", pct, onOpen, onFocus, sub, fluid, className, fav: favProp, locked: lockedProp, badge }: {
  item: Item; variant?: ArtVariant; pct?: number; onOpen: (i: Item) => void; onFocus?: () => void; sub?: string; fluid?: boolean; className?: string; fav?: boolean; locked?: boolean; badge?: boolean
}) {
  const favSel = useApp((s) => favProp === undefined && !!s.profileId && !!s.data[s.profileId]?.favs.includes(item.id))
  const lockedSel = useApp((s) => { if (lockedProp !== undefined) return false; const p = s.profiles.find((x) => x.id === s.profileId); return !!p?.pin && p.locked.includes(`${item.kind}|${item.group}`) })
  const fav = favProp ?? favSel
  const locked = lockedProp ?? lockedSel
  const onMenu = useItemMenu(item, onOpen)
  const live = item.kind === "live"
  useEffect(() => wantMeta(item), [item]) // shown = looked up in the background (lib/meta/queue.ts)
  const chip = "absolute top-2 grid size-7 place-items-center rounded-full bg-black/60"
  return (
    <button
      data-nav
      data-card
      data-poster
      data-live={live ? "" : undefined}
      data-id={item.id}
      data-hold={onMenu ? "" : undefined}
      onClick={() => onOpen(item)}
      onContextMenu={onMenu && ((e) => { e.preventDefault(); onMenu(e.currentTarget) })}
      onFocus={onFocus}
      className={cn("block shrink-0 text-start", fluid ? "w-full" : variant === "wide" ? "w-64" : "w-[9.5rem]", className)}
    >
      <div data-tilewrap className="relative rounded-2xl">
      <Art item={item} variant={variant} data-tile data-fade onLoadCapture={(e: SyntheticEvent<HTMLElement>) => { if ((e.target as HTMLImageElement).loading === "lazy") e.currentTarget.setAttribute("data-loaded", "") }} className="rounded-[inherit]">
        {fav && <span className={cn(chip, "end-2")}><Star className="size-4 fill-yellow-400 text-yellow-400" /></span>}
        {locked && <span className={cn(chip, "start-2")}><Lock className="size-4 text-white" /></span>}
        <SourceBadge item={item} on={badge} className={cn("absolute start-2", pct ? "bottom-3" : "bottom-2")} />
        {pct ? <div dir="ltr" className="absolute inset-x-0 bottom-0 h-1 bg-white/25"><div className="h-full bg-accent-blue" style={{ width: `${pct}%` }} /></div> : null}
      </Art>
      <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </div>
      <div className="card-info mt-2 px-1">
        <div dir="auto" className="truncate text-base text-foreground">{item.name}</div>
        {sub ? <div className="truncate text-sm text-muted-foreground">{sub}</div> : null}
      </div>
    </button>
  )
})

/** Home hero: blurred enlarged item image, big title, meta line, plot, Play + info + favourite. Full-bleed (cancels the Shell gutter). */
export function Hero({ item, onPlay, onInfo, onFav, isFav, kicker, children }: {
  item?: Item; onPlay: () => void; onInfo?: () => void; onFav: () => void; isFav?: boolean; kicker?: ReactNode; children?: ReactNode
}) {
  const t = useT()
  const meta = item ? [item.group, item.rating ? `★ ${fmt.digits(item.rating)}` : ""].filter(Boolean).join("  ·  ") : ""
  // two stacked layers: the new image fades in (opacity) over the previous one, which is dropped once covered
  const [layers, setLayers] = useState(() => (item?.logo ? [{ k: item.id, src: item.logo }] : []))
  useEffect(() => {
    const src = item?.logo
    if (!src) return setLayers([])
    setLayers((l) => (l[l.length - 1]?.src === src ? l : [...l.slice(-1), { k: item.id, src }]))
    const t = setTimeout(() => setLayers((l) => l.slice(-1)), 500)
    return () => clearTimeout(t)
  }, [item?.id, item?.logo])
  return (
    <section className="relative -ms-[var(--gs)] -me-[var(--gx)] mb-4 overflow-hidden bg-gradient-to-br from-accent-blue-container via-surface to-background">
      {layers.map((l, i) => (
        <div key={l.k} aria-hidden className={cn("absolute inset-0", i > 0 && "m-fade")}>
          <img src={l.src} alt="" className="size-full object-cover opacity-40" decoding="async" />
        </div>
      ))}
      <div className="absolute inset-0 bg-background/40" />
      <div className="absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-background via-background/70 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
      <div className="relative flex min-h-[min(20rem,55vh)] flex-col justify-end gap-3 ps-[var(--gs)] pe-[var(--gx)] pb-6 pt-[calc(var(--hdr)+2.5rem)] md:min-h-[min(24rem,50vh)]">
        {kicker ? <div className="text-sm font-medium uppercase tracking-widest text-accent-blue">{kicker}</div> : null}
        {item && (
          <>
            <h1 dir="auto" className="line-clamp-2 max-w-3xl text-4xl font-medium tracking-tight text-foreground">{item.name}</h1>
            {meta ? <div dir="auto" className="text-base text-foreground/80">{meta}</div> : null}
            {item.plot ? <p dir="auto" className="line-clamp-3 max-w-2xl text-base text-muted-foreground">{item.plot}</p> : null}
            <div className="mt-2 flex items-center gap-3">
              <Pill variant="primary" onClick={onPlay}><Play className="fill-current" />{t("common.play")}</Pill>
              {onInfo && <RoundButton label={t("common.moreInfo")} onClick={onInfo}><Info /></RoundButton>}
              <RoundButton label={t(isFav ? "common.removeFav" : "common.addFav")} active={isFav} onClick={onFav}>
                <Star className={isFav ? "fill-yellow-400 text-yellow-400" : ""} />
              </RoundButton>
            </div>
          </>
        )}
        {children}
      </div>
    </section>
  )
}

/** Brand accent of the logo (fixed, not the theme accent): the playhead at the end of the wordmark's line and of the icon's "l". */
const LEEN_RED = "#ff5436"
/** The wordmark's one line, shared with public/wordmark.svg (and the splash in index.html): "leen" in script, monoline 9.5, x-height 44..80. */
const WM = "M8 68C28 62 47 40 46 22C45 7 28 8 26 26C24 46 24 80 45 80C66 80 87 68 85 55C83 41 63 42 62 60C61 73 70 80 82 80C103 80 124 68 122 55C120 41 100 42 99 60C98 73 107 80 118 80C138 80 146 64 149 46V80C149 60 158 44 173 44C187 44 190 54 190 64V79"

/**
 * Leen wordmark (same artwork as public/wordmark.svg): "leen" handwritten in ONE unbroken line, with a round
 * signal-red playhead where the line ends: the name reads as something playing. The line takes `currentColor` (theme text colour); the playhead
 * stays brand red. Size it by height (`h-8`).
 * `animate` plays the intro once: the line is written from start to end, then the playhead pops (`.wm-anim` in index.css, follows settings.motion).
 */
export function LeenWordmark({ className, animate }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 3 203 90" role="img" aria-label="Leen" className={cn("w-auto shrink-0", animate && "wm-anim", className)}>
      <path className="wm-l" pathLength={1} d={WM} fill="none" stroke="currentColor" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle className="wm-knob" cx="190" cy="79" r="9.5" fill={LEEN_RED} />
    </svg>
  )
}

/**
 * Leen app icon (same artwork as public/logo.svg): the wordmark's "l" on an ink tile, one white line with the red playhead
 * at its end. For the square spots (side rail, phone app bar); anywhere with room for a name uses LeenWordmark.
 */
export function LeenMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="Leen" className={cn("shrink-0", className)}>
      <rect width="100" height="100" rx="24" fill="#121317" />
      <g transform="translate(50 50) scale(.9) translate(-51 -46.5)">
        <path d="M20 66C42 58 63 42 62 26C61 11 43 12 41 30C39 50 38 80 58 80C66 80 73 76 78 69" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="78" cy="69" r="10" fill={LEEN_RED} />
      </g>
    </svg>
  )
}

/* ---------- loading skeletons (same footprints as the real Card / Rail / Hero so nothing jumps when data arrives) ---------- */
const sk = "skel"

export const SkelBar = ({ className }: { className?: string }) => <div aria-hidden className={cn(sk, "h-4 rounded-full", className)} />

export function SkelCard({ variant = "poster", fluid }: { variant?: ArtVariant; fluid?: boolean }) {
  return (
    <div aria-hidden className={cn("shrink-0", fluid ? "w-full" : variant === "wide" ? "w-64" : "w-[9.5rem]")}>
      <div className={cn(sk, "rounded-2xl", RATIO[variant])} />
      <SkelBar className="mx-1 mt-3 w-3/4" />
    </div>
  )
}

export function SkelRail({ variant = "poster", n = 10, title = true }: { variant?: ArtVariant; n?: number; title?: boolean }) {
  return (
    <section aria-hidden className="-ms-[var(--gs)] -me-[var(--gx)] mb-2">
      {title && <div className={cn(sk, "ms-[var(--gs)] me-[var(--gx)] mb-1 h-7 w-56 rounded-full")} />}
      <div className="rail !mx-0 overflow-hidden">{Array.from({ length: n }, (_, i) => <SkelCard key={i} variant={variant} />)}</div>
    </section>
  )
}

export function SkelGrid({ variant = "poster", n = 18 }: { variant?: ArtVariant; n?: number }) {
  return (
    <div aria-hidden className="grid gap-4 pt-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${variant === "wide" ? "14rem" : "9.5rem"}, 1fr))` }}>
      {Array.from({ length: n }, (_, i) => <SkelCard key={i} variant={variant} fluid />)}
    </div>
  )
}

