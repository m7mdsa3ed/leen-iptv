import { Fragment, type ReactNode } from "react"
import { Check, ChevronLeft, ChevronRight, Play, Star, X } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Pill, RoundButton } from "@/components/gtv"
import { useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { useBackStep } from "@/lib/nav"
import { cn } from "@/lib/utils"
import { mmss } from "@/player/util"
import { openTrailer } from "@/components/TrailerModal"
import type { useDetail, DetailRating } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import type { Person, Trailer } from "@/lib/meta/types"
import { Leaves } from "@/components/tv/leaves"

/* Details parts every layout's Detail page uses (look: common/shared.css "Details"). */
type D = ReturnType<typeof useDetail>

/** The episode's details (what the episode page used to be): still with code + title, air date / length / rating, plot, credits,
 *  guest stars; Play (Resume from / Play from beginning), watched, previous / next episode. Back closes it. */
export function EpisodeDialog({ D, e, onPick, onClose }: { D: D; e: Episode; onPick: (e: Episode) => void; onClose: () => void }) {
  const t = useT()
  const mobile = useMode() === "mobile"
  const E = D.epInfo(e)
  useBackStep(true, onClose)
  const play = (fromStart?: boolean) => { onClose(); D.playEp(e, fromStart) }
  const rows: [string, ReactNode][] = [[t("pages.episode.directedBy"), E.directors.join(", ")], [t("pages.episode.writtenBy"), E.writers.join(", ")]]
  return (
    <div data-modal role="dialog" aria-modal="true" aria-label={`${E.code} ${e.title}`} onClick={(ev) => ev.target === ev.currentTarget && onClose()}
      className={cn("fixed inset-0 z-50 flex m-fade bg-black/70", mobile ? "items-end" : "items-center justify-center p-4")}>
      <Leaves />
      <div className={cn("flex w-full flex-col overflow-hidden bg-surface text-foreground shadow-2xl", mobile ? "m-rise max-h-[92vh] rounded-t-[28px] pb-[var(--safe-b)]" : "m-pop max-h-[min(48rem,calc(100vh-2rem))] max-w-3xl rounded-[28px]")}>
        <div className="relative aspect-video max-h-[42vh] w-full shrink-0 overflow-hidden bg-surface-2">
          {(E.still || D.backdrops[0]) && <img src={E.still || D.backdrops[0]} alt="" decoding="async" className="size-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/30 to-transparent" />
          <button data-nav data-pill aria-label={t("common.close")} onClick={onClose} className="absolute end-3 top-3 grid size-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><X className="size-5" /></button>
          <div className="absolute inset-x-0 bottom-0 px-6 pb-4">
            <div className="text-sm font-semibold uppercase tracking-wide text-[var(--plex)]">{E.code}</div>
            <h2 dir="auto" className="mt-1 line-clamp-2 text-2xl font-semibold tracking-tight md:text-3xl">{e.title}</h2>
          </div>
          {E.pct > 0 && E.pct < 95 && <div dir="ltr" className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-[var(--plex)]" style={{ width: `${E.pct}%` }} /></div>}
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-6 pb-2 pt-3">
          {(E.air || E.runtime || E.rating) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-foreground/80">
              {[E.air, E.runtime].filter(Boolean).map((x, i) => <Fragment key={x}>{i > 0 && <span aria-hidden className="opacity-50">·</span>}<bdi>{x}</bdi></Fragment>)}
              {E.rating && <Score r={{ source: "TMDB", value: E.rating }} name="TMDB" />}
            </div>
          )}
          {E.plot && <p dir="auto" className="mt-3 text-base leading-relaxed text-foreground/85">{E.plot}</p>}
          <Rows rows={rows} className="mt-4" />
          {E.guests.length > 0 && (
            <section className="mt-5">
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">{t("pages.episode.guests")}</h3>
              <div data-nav-group className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                {E.guests.map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => { onClose(); D.openPerson(c) }} />)}
              </div>
            </section>
          )}
        </div>

        <div data-nav-group className="flex items-center gap-2 border-t border-foreground/10 px-6 py-4">
          {e.missing ? <span className="text-base text-muted-foreground">{D.missingLabel(e)}</span> : <>
            {/* one button (never swapped, so focus stays on it when progress changes while the dialog is open); in progress it asks Resume from / Play from beginning */}
            <ActionsMenu
              items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(E.resumeAt) }), run: () => play() }, { label: t("gtv.detail.fromStart"), run: () => play(true) }]}
              trigger={(o) => (
                <Pill variant="primary" data-autofocus="" aria-haspopup={E.resumeAt > 0 ? "menu" : undefined} aria-expanded={E.resumeAt > 0 ? o.open : undefined}
                  onClick={(ev) => (E.resumeAt > 0 ? o.toggle(ev) : play())}>
                  <Play className="fill-current" />{t(E.resumeAt > 0 ? "pages.episode.resume" : "pages.episode.play")}
                </Pill>
              )}
            />
            <RoundButton label={t(E.watched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")} aria-pressed={E.watched} onClick={() => D.toggleEpWatched(e)} className={E.watched ? "bg-[var(--plex)] text-[var(--plex-fg)]" : undefined}><Check /></RoundButton>
          </>}
          <div className="ms-auto flex gap-2">
            <RoundButton label={t("pages.episode.prev")} disabled={!E.prev} className={!E.prev ? "opacity-40" : undefined} onClick={() => E.prev && onPick(E.prev)}><ChevronLeft className="rtl-flip" /></RoundButton>
            <RoundButton label={t("pages.episode.next")} disabled={!E.next} className={!E.next ? "opacity-40" : undefined} onClick={() => E.next && onPick(E.next)}><ChevronRight className="rtl-flip" /></RoundButton>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A rating with its source's mark (IMDb / TMDB badge, Rotten Tomatoes fresh or rotten dot, Metascore box, else a star). */
export function Score({ r, name }: { r: DetailRating; name: string }) {
  const n = parseFloat(r.value)
  const mark = r.source === "IMDb" ? <b className="rounded-sm bg-[#f5c518] px-1 text-xs font-black leading-5 text-black">IMDb</b>
    : r.source === "TMDB" ? <b className="rounded-sm bg-[#01b4e4] px-1 text-xs font-black leading-5 text-[#0d253f]">TMDB</b>
    : r.source === "Rotten Tomatoes" ? <span className={cn("size-4 rounded-full", n >= 60 ? "bg-[#fa320a]" : "bg-[#0ac855]")} />
    : r.source === "Metascore" ? <b className={cn("grid h-6 min-w-6 place-items-center rounded-sm px-1 text-sm", n >= 61 ? "bg-[#66cc33] text-black" : n >= 40 ? "bg-[#ffcc33] text-black" : "bg-[#ff0000] text-white")}>{r.value}</b>
    : <Star className="size-4 fill-current text-[var(--plex)]" />
  return (
    <span className="inline-flex items-center gap-1.5 text-base font-medium">
      <span className="sr-only">{name}</span>{mark}{r.source !== "Metascore" && <span dir="ltr">{r.value}</span>}
    </span>
  )
}

/** Label / value rows (label column muted); rows with an empty value are dropped. */
export function Rows({ rows, className }: { rows: [string, ReactNode][]; className?: string }) {
  const r = rows.filter(([, v]) => v)
  if (!r.length) return null
  return (
    <dl className={cn("grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-base", className)}>
      {r.map(([k, v]) => <Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd dir="auto" className="min-w-0 break-words">{v}</dd></Fragment>)}
    </dl>
  )
}

/** YouTube still with a play mark, video name and type (provider text). Opens the trailer modal. */
export function TrailerTile({ v }: { v: Trailer }) {
  return (
    <button data-nav data-card onClick={() => openTrailer(v)} className="block w-64 shrink-0 text-start">
      <div data-tilewrap className="relative rounded-2xl">
        <div data-tile className="relative aspect-video overflow-hidden rounded-[inherit] bg-surface">
          <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.key)}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          <span className="absolute inset-0 m-auto grid size-11 place-items-center rounded-full bg-black/60 text-white"><Play className="size-5 fill-current" /></span>
        </div>
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </div>
      <div className="card-info mt-2 px-1">
        <div dir="auto" className="truncate text-base text-foreground">{v.name}</div>
        <div className="truncate text-sm text-muted-foreground">{v.type}</div>
      </div>
    </button>
  )
}

/** Round photo (or initial), name, role. Opens the person page. */
export function PersonTile({ p, onOpen }: { p: Person; onOpen: () => void }) {
  return (
    <button data-nav onClick={onOpen} className="flex w-28 shrink-0 flex-col items-center rounded-2xl p-1 text-center">
      {p.photo ? <img src={p.photo} alt="" loading="lazy" decoding="async" className="size-24 rounded-full bg-surface-2 object-cover" /> : <div className="grid size-24 place-items-center rounded-full bg-surface-2 text-2xl font-medium">{p.name.slice(0, 1)}</div>}
      <div dir="auto" className="mt-2 w-full truncate text-sm">{p.name}</div>
      {p.role && <div dir="auto" className="w-full truncate text-xs text-muted-foreground">{p.role}</div>}
    </button>
  )
}
