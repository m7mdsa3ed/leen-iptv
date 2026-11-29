import { useState, type ReactNode } from "react"
import { ArrowLeft, Check, Info } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Logo, Shell } from "@/components/tv/ui"
import { Awards } from "@/components/tv/title-art"
import { WhereToWatch } from "@/components/tv/where-to-watch"
import { openTrailer } from "@/components/TrailerModal"
import { useCatalog } from "@/lib/catalog"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { mmss } from "@/player/util"
import { useDetail } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import { SourceBadge, SourceChooser } from "../../common/source-ui"
import { EpisodeDialog, Rows, Score } from "../../common/detail-parts"
import { TitleRow } from "../ui"

type D = ReturnType<typeof useDetail>

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="lt-block" aria-label={title}><h2 className="lt-sec-title">{title}</h2>{children}</section>
)

/**
 * Lite Details: a plain info page. A small poster beside the title, one line of facts, ratings, the actions as text buttons;
 * then plain blocks: Episodes as a numbered list, About (plot + facts table), Cast & crew as text links, Extras as text links, More like this as rows.
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const [ep, setEp] = useState<Episode | null>(null)
  const { item, isSeries, loading, plot, ratings, poster, fav, toggleFav, seasons } = D
  if (!item) return <Empty><div className="flex flex-col items-center gap-4">{ready ? t("common.notFound") : t("common.loading")}{ready && <button type="button" data-nav data-pill data-primary data-autofocus="" onClick={D.back} className="lt-btn lt-btn-main">{t("common.back")}</button>}</div></Empty>

  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const rp = isSeries ? re?.item : item
  const barPct = D.resuming && rp ? D.pct(rp) : 0
  const code = re ? t("pages.episode.code", { s: re.season, e: re.num }) : ""
  const mainLabel = isSeries && re ? t(D.resuming ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code }) : D.resuming ? t("gtv.detail.resume") : t("gtv.detail.watch")
  const line = [...D.chips, isSeries && seasons.length > 0 ? fmt.plural("gtv.detail.seasons", seasons.length) : "", D.stream.res].filter(Boolean).join("  \u00b7  ")
  const src = D.alternatives.find((a) => a.item.id === D.selected?.id)?.source
  const people = [...D.cast.slice(0, 20), ...D.crew]
  const rows: [string, ReactNode][] = [
    [t(isSeries ? "gtv.detail.createdBy" : "gtv.detail.directedBy"), D.directors.join(", ")],
    [t("gtv.detail.starring"), D.cast.length ? D.cast.slice(0, 5).map((c) => c.name).join(", ") : D.castText],
    [t("lt.detail.genres"), D.genres.length > 0 && <span data-nav-group className="flex flex-wrap gap-x-3 gap-y-1">{D.genres.map((g) => <button key={g} type="button" data-nav onClick={() => D.openGenre(g)} className="lt-link">{g}</button>)}</span>],
    [t(isSeries ? "gtv.detail.network" : "gtv.detail.studio"), D.studios.slice(0, 2).join(", ")],
    [t("gtv.detail.original"), D.original],
    [t("gtv.detail.status"), D.status],
    [t("gtv.detail.category"), item.group && <button type="button" data-nav onClick={() => D.openCategory()} className="lt-link">{item.group}</button>],
    [t("gtv.detail.video"), [D.stream.res, D.stream.video].filter(Boolean).join(" \u00b7 ")],
    [t("gtv.detail.audio"), [D.stream.audio, D.stream.ch].filter(Boolean).join(" \u00b7 ")],
    [t("gtv.detail.source"), src?.name],
  ]

  return (
    <Shell page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-8">
        <section aria-label={D.title} className="lt-info">
          {poster && <Logo w={152} item={poster} className="lt-poster" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              {!isTv && <button type="button" data-nav data-pill onClick={D.back} aria-label={t("gtv.back")} title={t("gtv.back")} className="lt-icon"><ArrowLeft aria-hidden className="rtl-flip" /></button>}
              <span className="lt-kicker">{t(isSeries ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
              <SourceBadge item={D.selected ?? item} />
              {loading && <span role="status" className="lt-busy">{t("gtv.detail.loading")}</span>}
            </div>
            <h1 dir="auto" className="lt-h1">{D.title}</h1>
            {line && <p className="lt-sub lt-facts">{line}</p>}
            {ratings.length > 0 && <div className="lt-ratings">{ratings.map((r) => <Score key={r.source} r={r} name={D.ratingName(r.source)} />)}</div>}
            {D.tagline && <p dir="auto" className="lt-tagline">{D.tagline}</p>}
            <div data-nav-group className="lt-actions">
              <ActionsMenu
                items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(D.resumeAt) }), run: () => D.playMain() }, { label: t("gtv.detail.fromStart"), run: () => D.playMain(true) }]}
                trigger={(o) => (
                  <button type="button" data-nav data-pill data-primary data-autofocus="" aria-haspopup={D.resumeAt > 0 ? "menu" : undefined} aria-expanded={D.resumeAt > 0 ? o.open : undefined} aria-busy={D.waiting || undefined}
                    onClick={(e) => (D.resumeAt > 0 ? o.toggle(e) : D.playMain())} className="lt-btn lt-btn-main">
                    <span className="truncate">{D.waiting ? t("common.loading") : mainLabel}</span>
                    {barPct > 0 && barPct < 95 && <span className="opacity-80">{t("lt.pct", { n: fmt.number(barPct) })}</span>}
                  </button>
                )}
              />
              {D.trailer && <button type="button" data-nav data-pill onClick={() => openTrailer(D.trailer!)} className="lt-btn">{t("trailer.button")}</button>}
              <button type="button" data-nav data-pill aria-pressed={fav} onClick={toggleFav} className="lt-btn">{t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")}</button>
              <ActionsMenu items={D.marks} trigger={(o) => <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="lt-btn">{t("common.moreOptions")}</button>} />
            </div>
            <SourceChooser className="mt-3" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
            {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
          </div>
        </section>

        {isSeries && <Block title={t("gtv.detail.episodes")}><Episodes D={D} onInfo={setEp} /></Block>}
        <Block title={t("lt.detail.about")}>
          {plot ? <p dir="auto" className="lt-plot">{plot}</p> : loading ? <p className="lt-sub">{t("gtv.detail.loading")}</p> : <p className="lt-sub">{t("lt.detail.noPlot")}</p>}
          <Awards text={D.awards} className="mt-2" />
          {D.next && <p className="mt-2">{t("gtv.detail.next", { code: t("pages.episode.code", { s: D.next.s, e: D.next.e }), date: fmt.date(new Date(`${D.next.air}T12:00:00`), { year: "numeric", month: "short", day: "numeric" }) })}</p>}
          <Rows rows={rows} className="lt-table" />
          <WhereToWatch avail={D.avail} className="mt-4" />
        </Block>
        {people.length > 0 && (
          <Block title={t("gtv.detail.cast")}>
            <ul data-nav-group className="lt-people">
              {people.map((c, i) => (
                <li key={`${c.name}:${i}`}><button type="button" data-nav data-pill onClick={() => D.openPerson(c)} className="lt-person"><span dir="auto" className="font-bold">{c.name}</span>{c.role && <span dir="auto" className="lt-sub">{c.role}</span>}</button></li>
              ))}
            </ul>
          </Block>
        )}
        {D.trailers.length > 0 && (
          <Block title={t("lt.detail.extras")}>
            <ul data-nav-group className="lt-list">
              {D.trailers.map((v) => <li key={v.key}><button type="button" data-nav data-pill onClick={() => openTrailer(v)} className="lt-row lt-link-row"><span dir="auto" className="lt-row-title flex-1">{v.name}</span></button></li>)}
            </ul>
          </Block>
        )}
        {D.similar.length > 0 && (
          <Block title={t("gtv.detail.similar")}>
            <ul data-nav-group className="lt-list lt-cols">{D.similar.map((i) => <li key={i.id}><TitleRow item={i} onOpen={D.open} /></li>)}</ul>
          </Block>
        )}
      </div>
      {ep && <EpisodeDialog D={D} e={ep} onPick={(e) => { if (e.season !== D.season) D.setSeason(e.season); setEp(e) }} onClose={() => setEp(null)} />}
    </Shell>
  )
}

/** Season keys, then the season as a numbered list: number, title, length / air date, state; OK plays, (i) opens its details. */
function Episodes({ D, onInfo }: { D: D; onInfo: (e: Episode) => void }) {
  const t = useT()
  const { seasons, season, shown, loading } = D
  return (
    <>
      {seasons.length > 1 && (
        <div data-nav-group="memory" className="lt-toolbar">
          {seasons.map((x) => <button key={x} type="button" data-nav data-pill aria-pressed={x === season} onClick={() => D.setSeason(x)} className="lt-btn">{t("gtv.detail.season", { n: x })}</button>)}
        </div>
      )}
      {season !== null && shown.length ? (
        <ol className="lt-list">
          {shown.map((e) => {
            const seen = D.watched(e.item), pct = D.pct(e.item)
            const current = !e.missing && D.episodes[D.resumeIdx]?.id === e.id
            const meta = D.epMeta(e)
            const sub = [D.epDur(e.dur), e.missing ? D.missingLabel(e) : meta?.air && fmt.date(new Date(`${meta.air}T12:00:00`), { year: "numeric", month: "short", day: "numeric" }), pct > 0 && !seen && t("lt.pct", { n: fmt.number(pct) })].filter(Boolean).join("  \u00b7  ")
            return (
              <li key={e.id} data-nav-group className={cn("lt-ep", e.missing && "opacity-60")}>
                <button type="button" data-nav data-pill onClick={() => D.playEp(e)} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined} className="lt-row">
                  <span dir="ltr" className="lt-num">{fmt.digits(e.num)}</span>
                  <span className="lt-row-main">
                    <span dir="auto" className="lt-row-title">{e.title}</span>
                    {sub && <span className="lt-sub">{sub}</span>}
                  </span>
                  {current && !seen && <span className="lt-tag">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}
                  {seen && <Check aria-label={t("hooks.detail.watched")} className="lt-flag" />}
                </button>
                <button type="button" data-nav data-pill aria-label={t("gtv.detail.epInfo")} title={t("gtv.detail.epInfo")} onClick={() => onInfo(e)} className="lt-icon"><Info aria-hidden /></button>
              </li>
            )
          })}
        </ol>
      ) : <p className="lt-sub">{loading ? t("gtv.detail.loading") : t("gtv.detail.noEpisodes")}</p>}
    </>
  )
}
