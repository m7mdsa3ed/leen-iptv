import { Fragment, useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, Check, CircleCheck, Clapperboard, EyeOff, GalleryHorizontal, LayoutGrid, List, MonitorPlay, MoreHorizontal, Play, Plus, RefreshCw, RotateCcw, Star, X } from "lucide-react"
import { Backdrop } from "@/components/Backdrop"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelBar } from "@/components/gtv"
import { Awards, TitleArt } from "@/components/tv/title-art"
import { WhereToWatch } from "@/components/tv/where-to-watch"
import { openMenu, playOnTv } from "@/components/tv/card-menu"
import { useCast } from "@/lib/sync"
import { pressed } from "@/lib/morph"
import { openTrailer } from "@/components/TrailerModal"
import { useCatalog } from "@/lib/catalog"
import { isTv, useMode } from "@/lib/device"
import { dots } from "@/lib/art"
import { tmdbAt } from "@/lib/art-pure"
import { fmt, useLang, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"
import { mmss } from "@/player/util"
import { useDetail } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import type { Person } from "@/lib/meta/types"
import { SourceBadge, SourceChooser } from "../../common/source-ui"
import { Glide } from "@/components/tv/glide"
import { useHero } from "@/lib/hero"
import { useLeave } from "@/lib/motion"
import { useRest } from "../rest"
import { PersonTile, Rows, Score, TrailerTile } from "../../common/detail-parts"

type D = ReturnType<typeof useDetail>
type Tab = "episodes" | "extras" | "cast" | "similar" | "details"
const DIRECT = ["Director"], CREATE = ["Creator"], WRITE = ["Writer", "Screenplay", "Story", "Novel", "Teleplay"]
const DAY = { year: "numeric", month: "short", day: "numeric" } as const

/**
 * Spotlight Details (screens.css "Details"), after the TV app's title page (tv/crates/leen/src/screens/detail.rs): the copy at the start (eyebrow, title art, tagline,
 * fact chips + ratings, genres, plot, who made it, what is left) over one line of labelled buttons (Resume + From the start, or Play; Trailer; Favorite;
 * Mark watched, which asks a show what to mark; More), the poster floating at the far end. Under it a TAB BAR: Episodes (shows), Extras, Cast & crew, More like this, Details; OK opens a tab
 * (Settings > Navigation > Open tabs and categories: resting on it does). Only one panel is mounted, so a big show stays light on a TV. Phones: the poster hides, the art runs above the copy.
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const { item, isSeries, loading, plot, ratings, poster, backdrops, fav, toggleFav, seasons } = D
  const tabs = ([
    isSeries && ["episodes", t("gtv.detail.episodes")],
    D.trailers.length > 0 && ["extras", t("sp.detail.extras")],
    D.cast.length + D.crew.length > 0 && ["cast", t("gtv.detail.cast")],
    D.similar.length > 0 && ["similar", t("gtv.detail.similar")],
    ["details", t("sp.detail.details")],
  ].filter(Boolean) as [Tab, string][])
  const [tab, setTab] = useState<Tab>(isSeries ? "episodes" : "details")
  useEffect(() => setTab(isSeries ? "episodes" : "details"), [id, isSeries])
  const cur = tabs.some(([k]) => k === tab) ? tab : tabs[0][0]
  const rest = useRest(250)
  const root = useRef<HTMLDivElement>(null), art = useRef<HTMLDivElement>(null)
  const tvs = useCast((s) => s.targets)
  useLeave(root, "page")
  useHero(art, (mobile || !!poster) && !!item, mobile)

  if (!item) return <Empty><div className="flex flex-col items-center gap-4">{ready ? t("common.notFound") : t("common.loading")}{ready && <Pill variant="primary" data-autofocus="" onClick={D.back}>{t("common.back")}</Pill>}</div></Empty>

  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const rp = isSeries ? re?.item : item
  const pr = rp ? D.progress(rp) : undefined
  const left = D.resumeAt > 0 && pr && pr.dur > pr.pos ? Math.max(1, Math.ceil((pr.dur - pr.pos) / 60)) : 0
  const barPct = D.resumeAt > 0 && rp ? D.pct(rp) : 0
  const code = re ? t("hooks.detail.code", { s: re.season, e: re.num }) : ""
  const mainLabel = re ? t(D.resumeAt > 0 ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code }) : D.resuming ? t("gtv.detail.resume") : t("gtv.detail.watch")
  const facts = [...D.chips, isSeries && seasons.length > 0 ? fmt.plural("gtv.detail.seasons", seasons.length) : "", D.stream.res].filter(Boolean) as string[]
  const menu = D.marks.slice(1).filter((m) => !("library" in m)) // the library has its own button, as on the TV
  const mark = <>{D.allWatched ? <EyeOff /> : <Check />}{t(D.allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")}</>
  const lead = (D.meta?.crew ?? []).filter((c) => (c.role ?? "").split(", ").some((r) => (isSeries ? CREATE : DIRECT).includes(r))).map((c) => c.name)
  const leads = lead.length ? lead : isSeries ? [] : D.directors
  const madeBy = [leads.length ? `${t(isSeries ? "gtv.detail.createdBy" : "gtv.detail.directedBy")} ${leads.slice(0, 3).join(", ")}` : "", D.studios.slice(0, 2).join(", ")].filter(Boolean)
  // Play on TV sends what the main button plays here (a show: its episode, once loaded) and from where
  const castId = isSeries ? re?.item.id : D.selected?.id
  const castOnTv = (el: Element) => {
    if (!castId) return
    pressed(el)
    playOnTv(tvs, D.title, { item_id: castId, series_id: isSeries ? D.selected!.id : null, position: item.kind === "live" ? null : D.resumeAt || null }, el.getBoundingClientRect())
  }

  return (
    <Shell page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div ref={root} className="under-top under-bleed under-bottom relative -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto">
        <section aria-label={D.title} className="sp-dhero">
          <div ref={mobile ? art : undefined} aria-hidden className="sp-dhero-art">{backdrops.length > 0 && <Backdrop srcs={backdrops} className="absolute inset-0" />}</div>
          <div className="sp-dhero-inner">
            {!mobile && poster && <div ref={art} className="sp-dposter"><Art item={poster} w={240} className="w-full rounded-[inherit]" /></div>}
            <div className="m-rise min-w-0 flex-1">
              {!isTv && <RoundButton label={t("gtv.back")} onClick={D.back} className="sp-round mb-5"><ArrowLeft className="rtl-flip" /></RoundButton>}
              <div className="flex flex-wrap items-center gap-3">
                <span className="sp-eyebrow">{t(D.resuming && left > 0 ? "common.continueWatching" : isSeries ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
                <SourceBadge item={D.selected ?? item} />
                {(D.selected ?? item).imax && <span className="sp-fact">IMAX</span>}
              </div>
              <TitleArt title={D.title} logo={D.logo} className="sp-dtitle" />
              {D.tagline && <p dir="auto" className="sp-dtag">{D.tagline}</p>}
              <div className="sp-facts">
                {facts.map((f) => <span key={f} className="sp-fact">{f}</span>)}
                {ratings.map((r) => <span key={r.source} className="sp-fact"><Score r={r} name={D.ratingName(r.source)} /></span>)}
                {loading && <RefreshCw role="status" aria-label={t("gtv.detail.loading")} className="size-4 animate-spin self-center text-muted-foreground" />}
              </div>
              {D.genres.length > 0 && (
                <div data-nav-group className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {D.genres.map((g) => <button key={g} type="button" data-nav onClick={() => D.openGenre(g)} className="sp-link">{g}</button>)}
                </div>
              )}
              {plot ? <p dir="auto" className="sp-plot">{plot}</p> : loading && <div className="mt-4 space-y-3"><SkelBar className="w-full" /><SkelBar className="w-2/3" /></div>}
              {madeBy.length > 0 && <p dir="auto" className="sp-dmade">{madeBy.map((x) => <span key={x}>{x}</span>)}</p>}
              {left > 0 && barPct > 0 && barPct < 95 && (
                <div className="sp-resume"><span dir="ltr" aria-hidden className="sp-track w-[16rem] max-w-[50%]"><span style={{ width: `${barPct}%` }} /></span>{fmt.plural("gtv.minLeft", left)}</div>
              )}
              <div data-nav-group className="sp-actions">
                <Pill variant="primary" data-autofocus="" aria-busy={D.waiting || undefined} onClick={() => D.playMain()} className="sp-play">
                  {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{mainLabel}{D.resumeAt > 0 && <> · <bdi dir="ltr" className="tabular-nums">{mmss(D.resumeAt)}</bdi></>}</span>
                </Pill>
                {D.resumeAt > 0 && <Pill onClick={() => D.playMain(true)} className="sp-ghost"><RotateCcw />{t("nav.menu.fromStart")}</Pill>}
                {tvs.length > 0 && castId && <Pill onClick={(ev) => castOnTv(ev.currentTarget)} className="sp-ghost"><MonitorPlay />{t("nav.menu.playOnTv")}</Pill>}
                {D.trailer && <Pill onClick={() => openTrailer(D.trailer!)} className="sp-ghost"><Clapperboard />{t("trailer.button")}</Pill>}
                <Pill aria-pressed={fav} aria-label={t(fav ? "common.removeFav" : "common.addFav")} onClick={toggleFav} className="sp-ghost"><Star className={fav ? "fill-current text-accent-blue" : undefined} />{t(fav ? "sp.detail.favorite" : "common.addFav")}</Pill>
                {D.library && <Pill aria-pressed={D.library.on} onClick={D.library.toggle} className="sp-ghost">{D.library.on ? <CircleCheck /> : <Plus />}{t(D.library.on ? "source.stremio.inLibrary" : "source.stremio.addLibrary")}</Pill>}
                {D.markings.length > 0
                  ? <ActionsMenu items={D.markings.map((m) => ({ label: m.label, icon: m.seen ? <Check /> : <EyeOff />, run: m.run }))} trigger={(o) => <Pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="sp-ghost">{mark}</Pill>} />
                  : <Pill disabled={isSeries} onClick={D.toggleWatched} className="sp-ghost">{mark}</Pill>}
                {menu.length > 0 && <ActionsMenu items={menu} trigger={(o) => <RoundButton label={t("common.moreOptions")} aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="sp-round"><MoreHorizontal /></RoundButton>} />}
              </div>
              <SourceChooser className="mt-4" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
              {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
            </div>
          </div>
        </section>

        <div className="ps-[var(--gs)] pe-[var(--gx)] pb-12">
          <div role="tablist" aria-label={D.title} data-nav-group="memory" className="sp-dtabs rail no-scrollbar">
            <Glide mark="under" fill={false} />
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" data-nav data-pill aria-selected={k === cur} aria-controls={`sp-dpanel-${k}`} onClick={() => setTab(k)} {...rest(() => setTab(k))} className="sp-dtab">{label}</button>
            ))}
          </div>
          <div id={`sp-dpanel-${cur}`} role="tabpanel" key={cur} className="m-fade pt-4">
            {cur === "episodes" && <Episodes D={D} />}
            {cur === "extras" && <div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{D.trailers.map((v) => <TrailerTile key={v.key} v={v} />)}</div>}
            {cur === "cast" && <div data-nav-group className="sp-cast">{[...D.cast.slice(0, 30), ...D.crew].map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => D.openPerson(c)} />)}</div>}
            {cur === "similar" && <div data-nav-group className="sp-grid">{D.similar.map((i) => <Card key={i.id} item={i} fluid onOpen={() => D.open(i)} />)}</div>}
            {cur === "details" && <Details D={D} />}
          </div>
        </div>
      </div>
    </Shell>
  )
}

const VIEWS = [["list", List, "sp.detail.viewList"], ["row", GalleryHorizontal, "sp.detail.viewRow"], ["grid", LayoutGrid, "sp.detail.viewGrid"]] as const

/** Season chips and how to show the season (kept with the account: `epView`), then its episodes as a list, a row or a grid; OK plays, a long press tells about it. */
function Episodes({ D }: { D: D }) {
  const t = useT()
  const view = useApp((s) => s.settings.epView) ?? "list"
  const setSettings = useApp((s) => s.setSettings)
  const { seasons, season, shown, loading } = D
  const seen = shown.filter((e) => D.watched(e.item)).length
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {seasons.length > 1 && (
          <div data-nav-group="memory" className="flex flex-wrap gap-2">
            {seasons.map((x) => <button key={x} type="button" data-nav data-pill aria-pressed={x === season} onClick={() => D.setSeason(x)} className="sp-chip">{t("gtv.detail.season", { n: x })}</button>)}
          </div>
        )}
        {shown.length > 0 && <span className="text-sm text-muted-foreground">{t("gtv.detail.seasonSeen", { seen: fmt.number(seen), total: fmt.number(shown.length) })}</span>}
        {shown.length > 0 && (
          <div role="group" aria-label={t("sp.detail.view")} data-nav-group className="ms-auto flex gap-2">
            {VIEWS.map(([v, Icon, k]) => <button key={v} type="button" data-nav data-pill aria-pressed={v === view} aria-label={t(k)} onClick={() => setSettings({ epView: v })} className="sp-chip sp-ep-view"><Icon aria-hidden /><span>{t(k)}</span></button>)}
          </div>
        )}
      </div>
      {season !== null && shown.length ? (
        <div data-nav-group className={view === "row" ? "sp-ep-row rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)] mt-2" : view === "grid" ? "sp-ep-grid" : "sp-ep-list"}>
          {shown.map((e) => <EpItem key={e.id} e={e} D={D} view={view} />)}
        </div>
      ) : loading ? (
        <div aria-hidden className="mt-4 flex gap-4 overflow-hidden">{Array.from({ length: 4 }, (_, i) => <div key={i} className="w-72 shrink-0"><div className="skel aspect-video w-full" /><SkelBar className="mt-3 w-3/4" /></div>)}</div>
      ) : <p className="mt-4 text-muted-foreground">{t("gtv.detail.noEpisodes")}</p>}
    </>
  )
}

/** One episode: a card (row, grid), or a line with its picture at the start (list). */
function EpItem({ e, D, view }: { e: Episode; D: D; view: "list" | "row" | "grid" }) {
  const t = useT()
  const meta = D.epMeta(e)
  const seen = D.watched(e.item)
  const pct = D.pct(e.item)
  const current = !e.missing && D.episodes[D.resumeIdx]?.id === e.id
  const plot = e.item.plot || meta?.plot
  const at = D.resumeOf(e.item)
  const line = view === "list"
  const tvs = useCast((s) => s.targets)
  const hold = (el: Element) => {
    const E = D.epInfo(e)
    const people = ([["pages.episode.directedBy", E.directors], ["pages.episode.writtenBy", E.writers], ["pages.episode.guests", E.guests.slice(0, 5).map((g) => g.name)]] as const).filter(([, v]) => v.length).map(([k, v]) => [t(k), v.join(", ")] as [string, string])
    const facts = [e.missing ? D.missingLabel(e) : E.air, E.runtime, E.rating && `TMDB ${E.rating}`, E.watched && t("hooks.detail.watched")].filter(Boolean) as string[]
    openMenu({ title: e.title, sub: `${D.title} · ${E.code}`, about: { facts, plot: E.plot, people }, at: el.getBoundingClientRect(), acts: e.missing ? [{ label: t("common.close"), icon: <X />, run: () => {} }] : [
    { label: at ? t("nav.menu.resumeAt", { time: mmss(at) }) : t("common.play"), icon: <Play />, run: () => D.playEp(e) },
    ...(at ? [{ label: t("nav.menu.fromStart"), icon: <RotateCcw />, run: () => D.playEp(e, true) }] : []),
    ...(tvs.length && D.selected ? [{ label: t("nav.menu.playOnTv"), icon: <MonitorPlay />, run: () => playOnTv(tvs, e.title, { item_id: e.item.id, series_id: D.selected!.id, position: at || null }, el.getBoundingClientRect()) }] : []),
    { label: t(seen ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched"), icon: seen ? <EyeOff /> : <Check />, run: () => D.toggleEpWatched(e) },
    ] })
  }
  const sub = [D.epDur(e.dur), e.missing ? D.missingLabel(e) : meta?.air && fmt.date(new Date(`${meta.air}T12:00:00`), DAY)].filter(Boolean).join(" · ")
  return (
    <div className={cn("sp-ep", e.missing && "opacity-60")}>
      <button type="button" data-nav data-card={line ? undefined : ""} data-pill={line ? "" : undefined} data-hold="" onClick={() => D.playEp(e)} onContextMenu={(ev) => { ev.preventDefault(); hold(ev.currentTarget) }} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined}
        aria-label={`${e.missing ? "" : t("pages.episode.play")} ${t("pages.episode.code", { s: e.season, e: e.num })} ${e.title}`} className={line ? "sp-ep-line" : "block w-full text-start"}>
        <span data-tilewrap className="sp-ep-pic relative block rounded-[var(--sp-r)]">
          <span data-tile className="relative block aspect-video overflow-hidden rounded-[inherit] bg-surface-2">
            {e.item.logo ? <img src={tmdbAt(e.item.logo, (line ? 180 : 320) * dots())} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-4xl font-bold text-muted-foreground">{fmt.number(e.num)}</span>}
            {seen && <span className="absolute end-2 top-2 grid size-7 place-items-center rounded-full bg-black/70 text-white"><Check className="size-4" /></span>}
            {current && !seen && <span className="sp-ep-now">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}
            {pct > 0 && !seen && <span dir="ltr" className="absolute inset-x-0 bottom-0 h-1 bg-white/25"><span className="block h-full bg-accent-blue" style={{ width: `${pct}%` }} /></span>}
          </span>
          <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
        </span>
        <span className={line ? "min-w-0 flex-1" : "mt-2.5 block px-1"}>
          <span dir="auto" className="line-clamp-1 text-base font-semibold"><bdi className="sp-ep-n me-1.5 text-accent-blue">{t("hooks.detail.ep", { n: fmt.number(e.num) })}</bdi>{e.title}</span>
          {sub && <span className="block truncate text-sm text-muted-foreground">{sub}</span>}
          {plot && <span dir="auto" className="sp-ep-plot mt-1 line-clamp-2 text-sm leading-relaxed text-foreground/70">{plot}</span>}
        </span>
      </button>
    </div>
  )
}

/** The Details tab: tagline, full plot, awards, next episode; the facts table; where to watch. */
function Details({ D }: { D: D }) {
  const t = useT()
  const { lang } = useLang()
  const { item, isSeries, stream, plot } = D
  if (!item) return null
  const names = (type: "language" | "region", codes: string[]) => codes.map((c) => { try { const n = new Intl.DisplayNames([lang], { type }).of(c); return n && n !== c ? n : c } catch { return c } }).join(", ")
  const crewBy = (roles: string[]) => (D.meta?.crew ?? []).filter((c) => (c.role ?? "").split(", ").some((r) => roles.includes(r)))
  const directors = crewBy(isSeries ? CREATE : DIRECT)
  const leads = directors.length ? directors : D.directors.map((name) => ({ name }) as Person)
  const people = (ps: Person[], n = 3) => ps.length > 0 && ps.slice(0, n).map((p, i) => (
    <Fragment key={p.name}>{i > 0 && ", "}<button type="button" data-nav onClick={() => D.openPerson(p)} className="sp-link">{p.name}</button></Fragment>
  ))
  const src = D.alternatives.find((a) => a.item.id === D.selected?.id)?.source
  const gb = stream.size ? `${fmt.number(Math.round(stream.size / 1e8) / 10)} GB` : ""
  const rows: [string, ReactNode][] = [
    [t(isSeries ? "gtv.detail.createdBy" : "gtv.detail.directedBy"), people(leads)],
    [t("gtv.detail.writtenBy"), people(crewBy(WRITE))],
    [t("gtv.detail.starring"), D.cast.length ? people(D.cast, 6) : D.castText],
    [t(isSeries ? "gtv.detail.network" : "gtv.detail.studio"), D.studios.slice(0, 2).join(", ")],
    [t("gtv.detail.original"), D.original],
    [t("gtv.detail.status"), D.status],
    [t("gtv.detail.language"), D.languages.length ? names("language", D.languages) : ""],
    [t("gtv.detail.country"), D.countries.length ? names("region", D.countries) : ""],
    [t("gtv.detail.category"), item.group && <button type="button" data-nav onClick={() => D.openCategory()} className="sp-link">{item.group}</button>],
    [t("gtv.detail.video"), [stream.res, stream.video].filter(Boolean).join(" · ")],
    [t("gtv.detail.audio"), [stream.audio, stream.ch, stream.langs?.length ? names("language", stream.langs) : ""].filter(Boolean).join(" · ")],
    [t("gtv.detail.format"), [stream.box, gb].filter(Boolean).join(" · ")],
    [t("gtv.detail.source"), src?.name],
    [t("gtv.detail.added"), stream.added ? fmt.date(new Date(stream.added * 1000), DAY) : ""],
  ]
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        {D.tagline && <p dir="auto" className="sp-prog">{D.tagline}</p>}
        {plot && <p dir="auto" className="mt-3 max-w-3xl text-base leading-relaxed text-foreground/85">{plot}</p>}
        <Awards text={D.awards} className="mt-4" />
        {D.next && <p className="mt-4 text-base text-foreground/80">{t("gtv.detail.next", { code: t("pages.episode.code", { s: D.next.s, e: D.next.e }), date: fmt.date(new Date(`${D.next.air}T12:00:00`), DAY) })}</p>}
        <WhereToWatch avail={D.avail} className="mt-6" />
      </div>
      <Rows rows={rows} className="sp-facts-table" />
    </div>
  )
}
