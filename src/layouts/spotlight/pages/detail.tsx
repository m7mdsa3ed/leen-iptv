import { Fragment, useEffect, useState, type ReactNode } from "react"
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Clapperboard, Info, MoreHorizontal, Play, RefreshCw } from "lucide-react"
import { Backdrop } from "@/components/Backdrop"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelBar } from "@/components/gtv"
import { Awards, TitleArt } from "@/components/tv/title-art"
import { WhereToWatch } from "@/components/tv/where-to-watch"
import { openTrailer } from "@/components/TrailerModal"
import { useCatalog } from "@/lib/catalog"
import { isTv, useMode } from "@/lib/device"
import { fmt, useLang, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { mmss } from "@/player/util"
import { useDetail } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import type { Person } from "@/lib/meta/types"
import { SourceBadge, SourceChooser } from "../../common/source-ui"
import { EpisodeDialog, PersonTile, Rows, Score, TrailerTile } from "../../common/detail-parts"

type D = ReturnType<typeof useDetail>
type Tab = "episodes" | "extras" | "cast" | "similar" | "details"
const DIRECT = ["Director"], CREATE = ["Creator"], WRITE = ["Writer", "Screenplay", "Story", "Novel", "Teleplay"]
const DAY = { year: "numeric", month: "short", day: "numeric" } as const

/**
 * Spotlight Details (spotlight.css "Details"). The first screen is a poster card beside the copy (Apple TV / Prime): poster, then
 * eyebrow, title art, fact chips + ratings, genres, a plot, and one action bar (Play / Resume menu, Trailer, Watchlist, Watched, More).
 * Under it a TAB BAR (Netflix / Disney+) instead of one long scroll: Episodes (shows), Extras, Cast & crew, More like this, Details.
 * Only one panel is mounted, so a big show stays light on a TV. Phones: the poster hides, the art runs above the copy.
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const [ep, setEp] = useState<Episode | null>(null)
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

  if (!item) return <Empty><div className="flex flex-col items-center gap-4">{ready ? t("common.notFound") : t("common.loading")}{ready && <Pill variant="primary" data-autofocus="" onClick={D.back}>{t("common.back")}</Pill>}</div></Empty>

  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const rp = isSeries ? re?.item : item
  const pr = rp ? D.progress(rp) : undefined
  const left = D.resuming && pr && pr.dur > pr.pos ? Math.max(1, Math.ceil((pr.dur - pr.pos) / 60)) : 0
  const barPct = D.resuming && rp ? D.pct(rp) : 0
  const code = re ? t("pages.episode.code", { s: re.season, e: re.num }) : ""
  const mainLabel = isSeries && re ? t(D.resuming ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code }) : D.resuming ? t("gtv.detail.resume") : t("gtv.detail.watch")
  const facts = [...D.chips, isSeries && seasons.length > 0 ? fmt.plural("gtv.detail.seasons", seasons.length) : "", D.stream.res].filter(Boolean) as string[]
  const menu = D.marks.slice(1)

  return (
    <Shell page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="under-top under-bleed under-bottom relative -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto">
        <section aria-label={D.title} className="sp-dhero">
          <div aria-hidden className="sp-dhero-art">{backdrops.length > 0 && <Backdrop srcs={backdrops} className="absolute inset-0" />}</div>
          <div className="sp-dhero-inner">
            {!mobile && poster && <div className="sp-dposter m-pop"><Art item={poster} className="w-full rounded-[inherit]" /></div>}
            <div className="m-rise min-w-0 flex-1">
              {!isTv && <RoundButton label={t("gtv.back")} onClick={D.back} className="sp-round mb-5"><ArrowLeft className="rtl-flip" /></RoundButton>}
              <div className="flex flex-wrap items-center gap-3">
                <span className="sp-eyebrow">{t(isSeries ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
                <SourceBadge item={D.selected ?? item} />
                {(D.selected ?? item).imax && <span className="sp-fact">IMAX</span>}
              </div>
              <TitleArt title={D.title} logo={D.logo} className="sp-dtitle" />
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
              <div data-nav-group className="sp-actions">
                <ActionsMenu
                  items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(D.resumeAt) }), run: () => D.playMain() }, { label: t("gtv.detail.fromStart"), run: () => D.playMain(true) }]}
                  trigger={(o) => (
                    <Pill variant="primary" data-autofocus="" aria-haspopup={D.resumeAt > 0 ? "menu" : undefined} aria-expanded={D.resumeAt > 0 ? o.open : undefined} aria-busy={D.waiting || undefined}
                      onClick={(e) => (D.resumeAt > 0 ? o.toggle(e) : D.playMain())} className="sp-play relative overflow-hidden">
                      {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{mainLabel}</span>
                      {left > 0 && <span className="opacity-70">{fmt.plural("gtv.minLeft", left)}</span>}
                      {barPct > 0 && barPct < 95 && <span aria-hidden dir="ltr" className="absolute inset-x-6 bottom-1.5 h-[3px] overflow-hidden rounded-full bg-background/25"><span className="block h-full bg-accent-blue" style={{ width: `${barPct}%` }} /></span>}
                    </Pill>
                  )}
                />
                {D.trailer && <RoundButton label={t("trailer.button")} title={t("trailer.button")} onClick={() => openTrailer(D.trailer!)} className="sp-round"><Clapperboard /></RoundButton>}
                <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} title={t("gtv.detail.listShort")} aria-pressed={fav} active={fav} onClick={toggleFav} className="sp-round">{fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}</RoundButton>
                <RoundButton label={t(D.allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")} title={t("hooks.detail.watched")} aria-pressed={D.allWatched} active={D.allWatched} onClick={D.toggleWatched} className="sp-round"><Check className={D.allWatched ? "text-accent-blue" : undefined} /></RoundButton>
                {menu.length > 0 && <ActionsMenu items={menu} trigger={(o) => <RoundButton label={t("common.moreOptions")} aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="sp-round"><MoreHorizontal /></RoundButton>} />}
              </div>
              <SourceChooser className="mt-4" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
              {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
            </div>
          </div>
        </section>

        <div className="ps-[var(--gs)] pe-[var(--gx)] pb-12">
          <div role="tablist" aria-label={D.title} data-nav-group="memory" className="sp-dtabs rail no-scrollbar">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" data-nav data-pill aria-selected={k === cur} aria-controls={`sp-dpanel-${k}`} onClick={() => setTab(k)} onFocus={() => isTv && setTab(k)} className="sp-dtab">{label}</button>
            ))}
          </div>
          <div id={`sp-dpanel-${cur}`} role="tabpanel" key={cur} className="m-fade pt-4">
            {cur === "episodes" && <Episodes D={D} onInfo={setEp} />}
            {cur === "extras" && <div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{D.trailers.map((v) => <TrailerTile key={v.key} v={v} />)}</div>}
            {cur === "cast" && <div data-nav-group className="sp-cast">{[...D.cast.slice(0, 30), ...D.crew].map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => D.openPerson(c)} />)}</div>}
            {cur === "similar" && <div data-nav-group className="sp-grid">{D.similar.map((i) => <Card key={i.id} item={i} fluid onOpen={() => D.open(i)} />)}</div>}
            {cur === "details" && <Details D={D} />}
          </div>
        </div>
      </div>
      {ep && <EpisodeDialog D={D} e={ep} onPick={(e) => { if (e.season !== D.season) D.setSeason(e.season); setEp(e) }} onClose={() => setEp(null)} />}
    </Shell>
  )
}

/** Season chips, then the season as a horizontal rail of episode cards (still, code, title, length); OK plays, (i) opens its details. */
function Episodes({ D, onInfo }: { D: D; onInfo: (e: Episode) => void }) {
  const t = useT()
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
      </div>
      {season !== null && shown.length ? (
        <div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)] mt-2">
          {shown.map((e) => <EpCard key={e.id} e={e} D={D} onInfo={() => onInfo(e)} />)}
        </div>
      ) : loading ? (
        <div aria-hidden className="mt-4 flex gap-4 overflow-hidden">{Array.from({ length: 4 }, (_, i) => <div key={i} className="w-72 shrink-0"><div className="skel aspect-video w-full" /><SkelBar className="mt-3 w-3/4" /></div>)}</div>
      ) : <p className="mt-4 text-muted-foreground">{t("gtv.detail.noEpisodes")}</p>}
    </>
  )
}

function EpCard({ e, D, onInfo }: { e: Episode; D: D; onInfo: () => void }) {
  const t = useT()
  const meta = D.epMeta(e)
  const seen = D.watched(e.item)
  const pct = D.pct(e.item)
  const current = !e.missing && D.episodes[D.resumeIdx]?.id === e.id
  const plot = e.item.plot || meta?.plot
  const sub = [D.epDur(e.dur), e.missing ? D.missingLabel(e) : meta?.air && fmt.date(new Date(`${meta.air}T12:00:00`), DAY)].filter(Boolean).join(" · ")
  return (
    <div className={cn("sp-ep", e.missing && "opacity-60")}>
      <button type="button" data-nav data-card onClick={() => D.playEp(e)} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined}
        aria-label={`${e.missing ? "" : t("pages.episode.play")} ${t("pages.episode.code", { s: e.season, e: e.num })} ${e.title}`} className="block w-full text-start">
        <span data-tilewrap className="relative block rounded-[var(--sp-r)]">
          <span data-tile className="relative block aspect-video overflow-hidden rounded-[inherit] bg-surface-2">
            {e.item.logo ? <img src={e.item.logo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-4xl font-bold text-muted-foreground">{fmt.number(e.num)}</span>}
            {seen && <span className="absolute end-2 top-2 grid size-7 place-items-center rounded-full bg-black/70 text-white"><Check className="size-4" /></span>}
            {current && !seen && <span className="sp-ep-now">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}
            {pct > 0 && !seen && <span dir="ltr" className="absolute inset-x-0 bottom-0 h-1 bg-white/25"><span className="block h-full bg-accent-blue" style={{ width: `${pct}%` }} /></span>}
          </span>
          <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
        </span>
        <span className="mt-2.5 block px-1">
          <span dir="auto" className="line-clamp-1 text-base font-semibold"><bdi className="me-1.5 text-accent-blue">{t("hooks.detail.ep", { n: fmt.number(e.num) })}</bdi>{e.title}</span>
          {sub && <span className="block truncate text-sm text-muted-foreground">{sub}</span>}
          {plot && <span dir="auto" className="mt-1 line-clamp-2 block text-sm leading-relaxed text-foreground/70">{plot}</span>}
        </span>
      </button>
      <RoundButton label={t("gtv.detail.epInfo")} title={t("gtv.detail.epInfo")} onClick={onInfo} className="sp-ep-info"><Info /></RoundButton>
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
