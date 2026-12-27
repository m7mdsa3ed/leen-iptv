import { Fragment, useState, type ReactNode } from "react"
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Clapperboard, Info, MoreHorizontal, Play, RefreshCw } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelBar } from "@/components/gtv"
import { Awards } from "@/components/tv/title-art"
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
import { Section } from "../ui"

type D = ReturnType<typeof useDetail>
const DIRECT = ["Director"], CREATE = ["Creator"], WRITE = ["Writer", "Screenplay", "Story", "Novel", "Teleplay"]
const DAY = { year: "numeric", month: "short", day: "numeric" } as const

/**
 * Mosaic Details: two columns, no hero. The start column is a catalogue card (poster, kind, facts, ratings, genres, actions, source chooser) that
 * stays put on desktop / TV while the end column scrolls: title, plot, then numbered sections: Episodes (shows), Extras, Cast & crew,
 * More like this, Details. Phones: one column (a small poster beside the title, then everything in order).
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const [ep, setEp] = useState<Episode | null>(null)
  const { item, isSeries, loading, plot, ratings, poster, fav, toggleFav, seasons } = D

  if (!item) return <Empty><div className="flex flex-col items-center gap-4">{ready ? t("common.notFound") : t("common.loading")}{ready && <Pill variant="primary" data-autofocus="" onClick={D.back} className="mo-btn">{t("common.back")}</Pill>}</div></Empty>

  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const rp = isSeries ? re?.item : item
  const pr = rp ? D.progress(rp) : undefined
  const left = D.resuming && pr && pr.dur > pr.pos ? Math.max(1, Math.ceil((pr.dur - pr.pos) / 60)) : 0
  const barPct = D.resuming && rp ? D.pct(rp) : 0
  const code = re ? t("pages.episode.code", { s: re.season, e: re.num }) : ""
  const mainLabel = isSeries && re ? t(D.resuming ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code }) : D.resuming ? t("gtv.detail.resume") : t("gtv.detail.watch")
  const facts = [...D.chips, isSeries && seasons.length > 0 ? fmt.plural("gtv.detail.seasons", seasons.length) : "", D.stream.res].filter(Boolean) as string[]
  const menu = D.marks.slice(1)
  let n = 0

  const actions = (
    <div data-nav-group className="mo-actions">
      <ActionsMenu
        items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(D.resumeAt) }), run: () => D.playMain() }, { label: t("gtv.detail.fromStart"), run: () => D.playMain(true) }]}
        trigger={(o) => (
          <Pill variant="primary" data-autofocus="" aria-haspopup={D.resumeAt > 0 ? "menu" : undefined} aria-expanded={D.resumeAt > 0 ? o.open : undefined} aria-busy={D.waiting || undefined}
            onClick={(e) => (D.resumeAt > 0 ? o.toggle(e) : D.playMain())} className="mo-btn mo-play relative overflow-hidden">
            {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{mainLabel}</span>
            {left > 0 && <span className="opacity-70">{fmt.plural("gtv.minLeft", left)}</span>}
            {barPct > 0 && barPct < 95 && <span aria-hidden dir="ltr" className="mo-play-bar"><span style={{ width: `${barPct}%` }} /></span>}
          </Pill>
        )}
      />
      {D.trailer && <RoundButton label={t("trailer.button")} title={t("trailer.button")} onClick={() => openTrailer(D.trailer!)} className="mo-sq"><Clapperboard /></RoundButton>}
      <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} title={t("gtv.detail.listShort")} aria-pressed={fav} active={fav} onClick={toggleFav} className="mo-sq">{fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}</RoundButton>
      <RoundButton label={t(D.allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")} title={t("hooks.detail.watched")} aria-pressed={D.allWatched} active={D.allWatched} onClick={D.toggleWatched} className="mo-sq"><Check className={D.allWatched ? "text-accent-blue" : undefined} /></RoundButton>
      {menu.length > 0 && <ActionsMenu items={menu} trigger={(o) => <RoundButton label={t("common.moreOptions")} title={t("common.moreOptions")} aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="mo-sq"><MoreHorizontal /></RoundButton>} />}
    </div>
  )

  return (
    <Shell page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="mo-detail under-top under-bottom">
        <aside className="mo-dcol" aria-label={D.title}>
          {!isTv && <RoundButton label={t("gtv.back")} onClick={D.back} className="mo-sq mo-back"><ArrowLeft className="rtl-flip" /></RoundButton>}
          {poster && <div className="mo-dposter m-pop"><Art item={poster} className="w-full" /></div>}
          <div className="mo-label-row">
            <span className="mo-label">{t(isSeries ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
            <SourceBadge item={D.selected ?? item} />
            {(D.selected ?? item).imax && <span className="mo-tag">IMAX</span>}
          </div>
          {mobile && <h1 dir="auto" className="mo-dtitle">{D.title}</h1>}
          <ul className="mo-facts">
            {facts.map((f) => <li key={f}>{f}</li>)}
            {loading && <li><RefreshCw role="status" aria-label={t("gtv.detail.loading")} className="size-4 animate-spin" /></li>}
          </ul>
          {ratings.length > 0 && <div className="mo-ratings">{ratings.map((r) => <Score key={r.source} r={r} name={D.ratingName(r.source)} />)}</div>}
          {D.genres.length > 0 && (
            <div data-nav-group className="mo-genres">
              {D.genres.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => D.openGenre(g)} className="mo-chip">{g}</button>)}
            </div>
          )}
          {actions}
          <SourceChooser className="mt-1" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
          {D.error && <p role="alert" className="text-destructive">{D.error}</p>}
        </aside>

        <div className="mo-dmain">
          {/* plain type, not the TMDB title art: those logos are mostly white and vanish on the paper theme */}
          {!mobile && <h1 dir="auto" className="mo-dtitle m-rise">{D.title}</h1>}
          {D.tagline && <p dir="auto" className="mo-tagline">{D.tagline}</p>}
          {plot ? <p dir="auto" className="mo-dplot">{plot}</p> : loading && <div className="mt-4 space-y-3"><SkelBar className="w-full" /><SkelBar className="w-2/3" /></div>}
          {isSeries && <Section n={++n} title={t("gtv.detail.episodes")}><Episodes D={D} onInfo={setEp} /></Section>}
          {D.trailers.length > 0 && <Section n={++n} title={t("mo.detail.extras")}><div data-nav-group className="rail mo-rail">{D.trailers.map((v) => <TrailerTile key={v.key} v={v} />)}</div></Section>}
          {D.cast.length + D.crew.length > 0 && (
            <Section n={++n} title={t("gtv.detail.cast")}>
              <div data-nav-group className="mo-people">{[...D.cast.slice(0, 24), ...D.crew].map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => D.openPerson(c)} />)}</div>
            </Section>
          )}
          {D.similar.length > 0 && (
            <Section n={++n} title={t("gtv.detail.similar")} count={fmt.plural("mo.count.titles", D.similar.length)}>
              <div data-nav-group className="mo-cells">{D.similar.map((i) => <Card key={i.id} item={i} fluid sub={i.year ? fmt.digits(i.year) : undefined} onOpen={() => D.open(i)} />)}</div>
            </Section>
          )}
          <Section n={++n} title={t("mo.detail.details")}><Details D={D} /></Section>
        </div>
      </div>
      {ep && <EpisodeDialog D={D} e={ep} onPick={(e) => { if (e.season !== D.season) D.setSeason(e.season); setEp(e) }} onClose={() => setEp(null)} />}
    </Shell>
  )
}

/** Season tabs, then the season as a numbered list (index, still, title + plot, length); OK plays, (i) opens its details. */
function Episodes({ D, onInfo }: { D: D; onInfo: (e: Episode) => void }) {
  const t = useT()
  const { seasons, season, shown, loading } = D
  const seen = shown.filter((e) => D.watched(e.item)).length
  return (
    <>
      <div className="mo-toolbar">
        {seasons.length > 1 && (
          <div data-nav-group="memory" className="flex flex-wrap gap-1.5">
            {seasons.map((x) => <button key={x} type="button" data-nav data-pill aria-pressed={x === season} onClick={() => D.setSeason(x)} className="mo-chip">{t("gtv.detail.season", { n: x })}</button>)}
          </div>
        )}
        {shown.length > 0 && <span className="mo-count ms-auto">{t("gtv.detail.seasonSeen", { seen: fmt.number(seen), total: fmt.number(shown.length) })}</span>}
      </div>
      {season !== null && shown.length ? (
        <ol className="mo-eps">{shown.map((e) => <EpRow key={e.id} e={e} D={D} onInfo={() => onInfo(e)} />)}</ol>
      ) : loading ? (
        <div aria-hidden className="mt-3 space-y-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skel h-16 w-full" />)}</div>
      ) : <p className="mo-muted mt-3">{t("gtv.detail.noEpisodes")}</p>}
    </>
  )
}

function EpRow({ e, D, onInfo }: { e: Episode; D: D; onInfo: () => void }) {
  const t = useT()
  const meta = D.epMeta(e)
  const seen = D.watched(e.item)
  const pct = D.pct(e.item)
  const current = !e.missing && D.episodes[D.resumeIdx]?.id === e.id
  const plot = e.item.plot || meta?.plot
  const sub = [D.epDur(e.dur), e.missing ? D.missingLabel(e) : meta?.air && fmt.date(new Date(`${meta.air}T12:00:00`), DAY)].filter(Boolean).join(" · ")
  return (
    <li data-nav-group className={cn("mo-ep", e.missing && "opacity-60")}>
      <button type="button" data-nav data-pill onClick={() => D.playEp(e)} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined}
        aria-label={`${e.missing ? "" : t("pages.episode.play")} ${t("pages.episode.code", { s: e.season, e: e.num })} ${e.title}`} className="mo-ep-main">
        <span aria-hidden className="mo-ep-n">{fmt.digits(String(e.num).padStart(2, "0"))}</span>
        <span className="mo-ep-still">
          {e.item.logo ? <img src={e.item.logo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : null}
          {seen && <span className="mo-ep-seen"><Check className="size-3.5" /></span>}
          {pct > 0 && !seen && <span dir="ltr" className="mo-ep-bar"><span style={{ width: `${pct}%` }} /></span>}
        </span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="mo-ep-title">{e.title}{current && !seen && <span className="mo-tag ms-2">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}</span>
          {sub && <span className="mo-ep-sub">{sub}</span>}
          {plot && <span dir="auto" className="mo-ep-plot">{plot}</span>}
        </span>
      </button>
      <RoundButton label={t("gtv.detail.epInfo")} title={t("gtv.detail.epInfo")} onClick={onInfo} className="mo-sq mo-ep-info"><Info /></RoundButton>
    </li>
  )
}

/** Details: awards, next episode, where to watch; the facts table. */
function Details({ D }: { D: D }) {
  const t = useT()
  const { lang } = useLang()
  const { item, isSeries, stream } = D
  if (!item) return null
  const names = (type: "language" | "region", codes: string[]) => codes.map((c) => { try { const n = new Intl.DisplayNames([lang], { type }).of(c); return n && n !== c ? n : c } catch { return c } }).join(", ")
  const crewBy = (roles: string[]) => (D.meta?.crew ?? []).filter((c) => (c.role ?? "").split(", ").some((r) => roles.includes(r)))
  const directors = crewBy(isSeries ? CREATE : DIRECT)
  const leads = directors.length ? directors : D.directors.map((name) => ({ name }) as Person)
  const people = (ps: Person[], k = 3) => ps.length > 0 && ps.slice(0, k).map((p, i) => (
    <Fragment key={p.name}>{i > 0 && ", "}<button type="button" data-nav onClick={() => D.openPerson(p)} className="mo-link">{p.name}</button></Fragment>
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
    [t("gtv.detail.category"), item.group && <button type="button" data-nav onClick={() => D.openCategory()} className="mo-link">{item.group}</button>],
    [t("gtv.detail.video"), [stream.res, stream.video].filter(Boolean).join(" · ")],
    [t("gtv.detail.audio"), [stream.audio, stream.ch, stream.langs?.length ? names("language", stream.langs) : ""].filter(Boolean).join(" · ")],
    [t("gtv.detail.format"), [stream.box, gb].filter(Boolean).join(" · ")],
    [t("gtv.detail.source"), src?.name],
    [t("gtv.detail.added"), stream.added ? fmt.date(new Date(stream.added * 1000), DAY) : ""],
  ]
  return (
    <div className="mo-details">
      <Rows rows={rows} className="mo-table" />
      <div className="min-w-0">
        <Awards text={D.awards} />
        {D.next && <p className="mt-3">{t("gtv.detail.next", { code: t("pages.episode.code", { s: D.next.s, e: D.next.e }), date: fmt.date(new Date(`${D.next.air}T12:00:00`), DAY) })}</p>}
        <WhereToWatch avail={D.avail} className="mt-4" />
      </div>
    </div>
  )
}
