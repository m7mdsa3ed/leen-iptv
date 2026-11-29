import { useState, type ReactNode } from "react"
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Clapperboard, Info, MoreHorizontal, Play, RefreshCw } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelBar } from "@/components/gtv"
import { Awards } from "@/components/tv/title-art"
import { WhereToWatch } from "@/components/tv/where-to-watch"
import { openTrailer } from "@/components/TrailerModal"
import { useCatalog } from "@/lib/catalog"
import { isTv, useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { mmss } from "@/player/util"
import { useDetail } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import { SourceBadge, SourceChooser } from "../../common/source-ui"
import { EpisodeDialog, PersonTile, Rows, Score, TrailerTile } from "../../common/detail-parts"

type D = ReturnType<typeof useDetail>

/** A titled block of the sheet. */
const Block = ({ title, children, className }: { title: string; children: ReactNode; className?: string }) => (
  <section className={cn("ch-block", className)} aria-label={title}><h3 className="ch-label ch-block-title">{title}</h3>{children}</section>
)

/**
 * Channel Details: a compact info sheet, like a set-top box's programme info. A small poster beside a header (kind, title, fact chips,
 * ratings, genres, plot) and one action row; under it ONE scroll of blocks: Episodes as a dense list, Extras, Cast & crew, More like this, Details table.
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const [ep, setEp] = useState<Episode | null>(null)
  const { item, isSeries, loading, plot, ratings, poster, fav, toggleFav, seasons } = D
  if (!item) return <Empty><div className="flex flex-col items-center gap-4">{ready ? t("common.notFound") : t("common.loading")}{ready && <Pill variant="primary" data-autofocus="" onClick={D.back}>{t("common.back")}</Pill>}</div></Empty>

  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const rp = isSeries ? re?.item : item
  const barPct = D.resuming && rp ? D.pct(rp) : 0
  const code = re ? t("pages.episode.code", { s: re.season, e: re.num }) : ""
  const mainLabel = isSeries && re ? t(D.resuming ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code }) : D.resuming ? t("gtv.detail.resume") : t("gtv.detail.watch")
  const facts = [...D.chips, isSeries && seasons.length > 0 ? fmt.plural("gtv.detail.seasons", seasons.length) : "", D.stream.res].filter(Boolean) as string[]
  const menu = D.marks.slice(1)
  const src = D.alternatives.find((a) => a.item.id === D.selected?.id)?.source
  const rows: [string, ReactNode][] = [
    [t(isSeries ? "gtv.detail.createdBy" : "gtv.detail.directedBy"), D.directors.join(", ")],
    [t("gtv.detail.starring"), D.cast.length ? D.cast.slice(0, 5).map((c) => c.name).join(", ") : D.castText],
    [t(isSeries ? "gtv.detail.network" : "gtv.detail.studio"), D.studios.slice(0, 2).join(", ")],
    [t("gtv.detail.original"), D.original],
    [t("gtv.detail.status"), D.status],
    [t("gtv.detail.category"), item.group && <button type="button" data-nav onClick={() => D.openCategory()} className="ch-link">{item.group}</button>],
    [t("gtv.detail.video"), [D.stream.res, D.stream.video].filter(Boolean).join(" · ")],
    [t("gtv.detail.audio"), [D.stream.audio, D.stream.ch].filter(Boolean).join(" · ")],
    [t("gtv.detail.source"), src?.name],
  ]

  return (
    <Shell page={item.kind === "live" ? "home" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-10">
        <section aria-label={D.title} className="ch-sheet m-rise">
          {!mobile && poster && <div className="ch-sheet-poster"><Art item={poster} className="w-full rounded-[inherit]" /></div>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              {!isTv && <RoundButton label={t("gtv.back")} onClick={D.back} className="ch-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
              <span className="ch-eyebrow">{t(isSeries ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
              <SourceBadge item={D.selected ?? item} />
              {loading && <RefreshCw role="status" aria-label={t("gtv.detail.loading")} className="size-4 animate-spin text-muted-foreground" />}
            </div>
            <h1 dir="auto" className="ch-sheet-title">{D.title}</h1>
            <div className="ch-facts">
              {facts.map((x) => <span key={x} className="ch-fact">{x}</span>)}
              {ratings.map((r) => <span key={r.source} className="ch-fact"><Score r={r} name={D.ratingName(r.source)} /></span>)}
            </div>
            {D.genres.length > 0 && (
              <div data-nav-group className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {D.genres.map((g) => <button key={g} type="button" data-nav onClick={() => D.openGenre(g)} className="ch-link">{g}</button>)}
              </div>
            )}
            {plot ? <p dir="auto" className="ch-sheet-plot">{plot}</p> : loading && <div className="mt-3 space-y-2"><SkelBar className="w-full" /><SkelBar className="w-2/3" /></div>}
            <div data-nav-group className="ch-actions">
              <ActionsMenu
                items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(D.resumeAt) }), run: () => D.playMain() }, { label: t("gtv.detail.fromStart"), run: () => D.playMain(true) }]}
                trigger={(o) => (
                  <Pill variant="primary" data-autofocus="" aria-haspopup={D.resumeAt > 0 ? "menu" : undefined} aria-expanded={D.resumeAt > 0 ? o.open : undefined} aria-busy={D.waiting || undefined}
                    onClick={(e) => (D.resumeAt > 0 ? o.toggle(e) : D.playMain())} className="ch-go relative overflow-hidden">
                    {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{mainLabel}</span>
                    {barPct > 0 && barPct < 95 && <span aria-hidden dir="ltr" className="ch-go-bar"><span style={{ transform: `scaleX(${barPct / 100})` }} /></span>}
                  </Pill>
                )}
              />
              {D.trailer && <RoundButton label={t("trailer.button")} title={t("trailer.button")} onClick={() => openTrailer(D.trailer!)} className="ch-round"><Clapperboard /></RoundButton>}
              <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} title={t("gtv.detail.listShort")} aria-pressed={fav} active={fav} onClick={toggleFav} className="ch-round">{fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}</RoundButton>
              <RoundButton label={t(D.allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")} title={t("hooks.detail.watched")} aria-pressed={D.allWatched} active={D.allWatched} onClick={D.toggleWatched} className="ch-round"><Check className={D.allWatched ? "text-accent-blue" : undefined} /></RoundButton>
              {menu.length > 0 && <ActionsMenu items={menu} trigger={(o) => <RoundButton label={t("common.moreOptions")} aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="ch-round"><MoreHorizontal /></RoundButton>} />}
            </div>
            <SourceChooser className="mt-3" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
            {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
          </div>
        </section>

        {isSeries && <Block title={t("gtv.detail.episodes")}><Episodes D={D} onInfo={setEp} /></Block>}
        {D.trailers.length > 0 && <Block title={t("ch.detail.extras")}><div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{D.trailers.map((v) => <TrailerTile key={v.key} v={v} />)}</div></Block>}
        {D.cast.length + D.crew.length > 0 && <Block title={t("gtv.detail.cast")}><div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{[...D.cast.slice(0, 30), ...D.crew].map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => D.openPerson(c)} />)}</div></Block>}
        {D.similar.length > 0 && <Block title={t("gtv.detail.similar")}><div data-nav-group className="rail !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{D.similar.map((i) => <Card key={i.id} item={i} onOpen={() => D.open(i)} />)}</div></Block>}
        <Block title={t("ch.detail.info")}>
          <div className="grid gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              {D.tagline && <p dir="auto" className="ch-prog">{D.tagline}</p>}
              <Awards text={D.awards} className="mt-2" />
              {D.next && <p className="mt-2 text-base text-foreground/80">{t("gtv.detail.next", { code: t("pages.episode.code", { s: D.next.s, e: D.next.e }), date: fmt.date(new Date(`${D.next.air}T12:00:00`), { year: "numeric", month: "short", day: "numeric" }) })}</p>}
              <WhereToWatch avail={D.avail} className="mt-4" />
            </div>
            <Rows rows={rows} className="ch-table" />
          </div>
        </Block>
      </div>
      {ep && <EpisodeDialog D={D} e={ep} onPick={(e) => { if (e.season !== D.season) D.setSeason(e.season); setEp(e) }} onClose={() => setEp(null)} />}
    </Shell>
  )
}

/** Season keys, then the season as a dense list: code, title, length / air date, progress; OK plays, (i) opens its details. */
function Episodes({ D, onInfo }: { D: D; onInfo: (e: Episode) => void }) {
  const t = useT()
  const { seasons, season, shown, loading } = D
  return (
    <>
      {seasons.length > 1 && (
        <div data-nav-group="memory" className="mb-2 flex flex-wrap gap-2">
          {seasons.map((x) => <button key={x} type="button" data-nav data-pill aria-pressed={x === season} onClick={() => D.setSeason(x)} className="ch-chip">{t("gtv.detail.season", { n: x })}</button>)}
        </div>
      )}
      {season !== null && shown.length ? (
        <ol className="ch-eps">
          {shown.map((e) => {
            const seen = D.watched(e.item), pct = D.pct(e.item)
            const current = !e.missing && D.episodes[D.resumeIdx]?.id === e.id
            const meta = D.epMeta(e)
            const sub = [D.epDur(e.dur), e.missing ? D.missingLabel(e) : meta?.air && fmt.date(new Date(`${meta.air}T12:00:00`), { year: "numeric", month: "short", day: "numeric" })].filter(Boolean).join(" · ")
            return (
              <li key={e.id} data-nav-group className={cn("ch-ep", e.missing && "opacity-60")}>
                <button type="button" data-nav data-pill onClick={() => D.playEp(e)} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined} className="ch-ep-main">
                  <span dir="ltr" className="ch-led ch-led-sm">{fmt.digits(String(e.num).padStart(2, "0"))}</span>
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate font-semibold">{e.title}</span>
                    {sub && <span className="block truncate text-sm text-muted-foreground">{sub}</span>}
                  </span>
                  {current && !seen && <span className="ch-tag">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}
                  {seen && <Check aria-label={t("hooks.detail.watched")} className="size-5 shrink-0 text-accent-blue" />}
                  {pct > 0 && !seen && <span dir="ltr" aria-hidden className="ch-ep-bar"><span style={{ transform: `scaleX(${pct / 100})` }} /></span>}
                </button>
                <RoundButton label={t("gtv.detail.epInfo")} title={t("gtv.detail.epInfo")} onClick={() => onInfo(e)} className="ch-round ch-ep-info"><Info /></RoundButton>
              </li>
            )
          })}
        </ol>
      ) : loading ? <div aria-hidden className="space-y-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skel h-12 rounded-lg" />)}</div>
        : <p className="text-muted-foreground">{t("gtv.detail.noEpisodes")}</p>}
    </>
  )
}
