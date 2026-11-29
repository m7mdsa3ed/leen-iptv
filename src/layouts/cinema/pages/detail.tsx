import { Fragment, useState, type ReactNode } from "react"
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Clapperboard, Info, MoreHorizontal, Play, RefreshCw } from "lucide-react"
import { Backdrop } from "@/components/Backdrop"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelBar, useStaged } from "@/components/gtv"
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
const DIRECT = ["Director"], CREATE = ["Creator"], WRITE = ["Writer", "Screenplay", "Story", "Novel", "Teleplay"], MUSIC = ["Original Music Composer", "Music"], PHOTO = ["Director of Photography"]
const DAY = { year: "numeric", month: "short", day: "numeric" } as const
const num = (n: number) => fmt.digits(String(n).padStart(2, "0"))

/** A numbered editorial section: "01" in gold italic, the serif heading, a hairline, then the body. */
function Section({ n, title, children, bleed }: { n: number; title: string; children: ReactNode; bleed?: boolean }) {
  return (
    <section aria-label={title} className="cn-dsec">
      <h2 className="cn-dsec-head"><span aria-hidden className="cn-reel-n">{num(n)}</span><span className="cn-reel-t">{title}</span></h2>
      {bleed ? children : <div className="mt-3">{children}</div>}
    </section>
  )
}

function Strip({ children }: { children: ReactNode }) {
  const staged = useStaged(children)
  return <div data-nav-group className="rail rail-in !mx-0 -ms-[var(--gs)] -me-[var(--gx)]">{staged}</div>
}

/**
 * Cinema Details (cinema.css "Details"): an editorial first screen over the backdrop: kind kicker, the title huge in serif (or its title art),
 * facts in spaced caps with gold dots, ratings, genres, a plot, one action bar (Play / Resume menu, Trailer, Watchlist, Watched, More), then the
 * credits set like a film poster's billing block. Under it ONE scroll of numbered sections: Episodes (shows), Extras, Cast, More like this, Details.
 * Episodes are a numbered running order, not tiles. Same hook (useDetail) as every layout.
 */
export default function Detail({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const [ep, setEp] = useState<Episode | null>(null)
  const { item, isSeries, loading, plot, ratings, poster, backdrops, fav, toggleFav, seasons } = D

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
  let n = 0

  return (
    <Shell page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="under-top under-bleed under-bottom relative -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto">
        <section aria-label={D.title} className="cn-dhero">
          <div aria-hidden className="cn-dhero-art">{backdrops.length > 0 && <Backdrop srcs={backdrops} className="absolute inset-0" />}</div>
          <div className="cn-dhero-inner">
            <div className="m-rise min-w-0 flex-1">
              {!isTv && <RoundButton label={t("gtv.back")} onClick={D.back} className="cn-icon-btn mb-6"><ArrowLeft className="rtl-flip" /></RoundButton>}
              <div className="flex flex-wrap items-center gap-3">
                <span className="cn-kicker">{t(isSeries ? "cn.detail.series" : "cn.detail.film")}</span>
                <SourceBadge item={D.selected ?? item} />
                {(D.selected ?? item).imax && <span className="cn-tag">IMAX</span>}
              </div>
              <TitleArt title={D.title} logo={D.logo} className="cn-dtitle" />
              <div className="cn-facts">
                {facts.map((f) => <span key={f}>{f}</span>)}
                {loading && <RefreshCw role="status" aria-label={t("gtv.detail.loading")} className="ms-3 size-4 animate-spin text-muted-foreground" />}
              </div>
              {ratings.length > 0 && <div className="cn-scores">{ratings.map((r) => <Score key={r.source} r={r} name={D.ratingName(r.source)} />)}</div>}
              {D.genres.length > 0 && (
                <div data-nav-group className="mt-3 flex flex-wrap gap-x-1 gap-y-1">
                  {D.genres.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => D.openGenre(g)} className="cn-link">{g}</button>)}
                </div>
              )}
              {plot ? <p dir="auto" className="cn-dplot">{plot}</p> : loading && <div className="mt-4 max-w-2xl space-y-3"><SkelBar className="w-full" /><SkelBar className="w-2/3" /></div>}
              <div data-nav-group className="cn-actions">
                <ActionsMenu
                  items={[{ label: t("gtv.detail.resumeFrom", { time: mmss(D.resumeAt) }), run: () => D.playMain() }, { label: t("gtv.detail.fromStart"), run: () => D.playMain(true) }]}
                  trigger={(o) => (
                    <Pill variant="primary" data-autofocus="" aria-haspopup={D.resumeAt > 0 ? "menu" : undefined} aria-expanded={D.resumeAt > 0 ? o.open : undefined} aria-busy={D.waiting || undefined}
                      onClick={(e) => (D.resumeAt > 0 ? o.toggle(e) : D.playMain())} className="cn-cta relative overflow-hidden">
                      {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{mainLabel}</span>
                      {left > 0 && <span className="opacity-70">{fmt.plural("gtv.minLeft", left)}</span>}
                      {barPct > 0 && barPct < 95 && <span aria-hidden dir="ltr" className="absolute inset-x-6 bottom-1.5 h-[2px] overflow-hidden bg-background/25"><span className="block h-full bg-background" style={{ width: `${barPct}%` }} /></span>}
                    </Pill>
                  )}
                />
                {D.trailer && <RoundButton label={t("trailer.button")} title={t("trailer.button")} onClick={() => openTrailer(D.trailer!)} className="cn-icon-btn"><Clapperboard /></RoundButton>}
                <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} title={t("gtv.detail.listShort")} aria-pressed={fav} active={fav} onClick={toggleFav} className="cn-icon-btn">{fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}</RoundButton>
                <RoundButton label={t(D.allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched")} title={t("hooks.detail.watched")} aria-pressed={D.allWatched} active={D.allWatched} onClick={D.toggleWatched} className="cn-icon-btn"><Check className={D.allWatched ? "text-accent-blue" : undefined} /></RoundButton>
                {menu.length > 0 && <ActionsMenu items={menu} trigger={(o) => <RoundButton label={t("common.moreOptions")} aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="cn-icon-btn"><MoreHorizontal /></RoundButton>} />}
              </div>
              <SourceChooser className="mt-4" alternatives={D.alternatives} selected={D.selected} onSelect={D.selectSource} />
              {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
              <Billing D={D} />
            </div>
            {!mobile && poster && <div aria-hidden className="cn-dposter m-pop"><Art item={poster} className="w-full rounded-[inherit]" /></div>}
          </div>
        </section>

        <div className="ps-[var(--gs)] pe-[var(--gx)] pb-12">
          {isSeries && <Section n={++n} title={t("gtv.detail.episodes")}><Episodes D={D} onInfo={setEp} /></Section>}
          {D.trailers.length > 0 && <Section n={++n} title={t("cn.detail.extras")} bleed><Strip>{D.trailers.map((v) => <TrailerTile key={v.key} v={v} />)}</Strip></Section>}
          {D.cast.length + D.crew.length > 0 && <Section n={++n} title={t("gtv.detail.cast")} bleed><Strip>{[...D.cast.slice(0, 30), ...D.crew].map((c, i) => <PersonTile key={`${c.name}:${i}`} p={c} onOpen={() => D.openPerson(c)} />)}</Strip></Section>}
          {D.similar.length > 0 && <Section n={++n} title={t("gtv.detail.similar")} bleed><Strip>{D.similar.map((i) => <Card key={i.id} item={i} onOpen={() => D.open(i)} />)}</Strip></Section>}
          <Section n={++n} title={t("cn.detail.details")}><Details D={D} /></Section>
        </div>
      </div>
      {ep && <EpisodeDialog D={D} e={ep} onPick={(e) => { if (e.season !== D.season) D.setSeason(e.season); setEp(e) }} onClose={() => setEp(null)} />}
    </Shell>
  )
}

/** People with one of these crew roles (TMDB names them in English). */
const crewBy = (D: D, roles: string[]) => (D.meta?.crew ?? []).filter((c) => (c.role ?? "").split(", ").some((r) => roles.includes(r)))

/** The billing block: the stars in large caps, then the credits run on in one condensed paragraph, the roles small and the names bold. Names open the person. */
function Billing({ D }: { D: D }) {
  const t = useT()
  const { isSeries } = D
  const directors = crewBy(D, isSeries ? CREATE : DIRECT)
  const leads = directors.length ? directors : D.directors.map((name) => ({ name }) as Person)
  const stars = D.cast.slice(0, 4)
  const lines: [string, Person[]][] = ([
    [t(isSeries ? "gtv.detail.createdBy" : "gtv.detail.directedBy"), leads.slice(0, 2)],
    [t("gtv.detail.writtenBy"), crewBy(D, WRITE).slice(0, 3)],
    [t("cn.detail.music"), crewBy(D, MUSIC).slice(0, 1)],
    [t("cn.detail.photography"), crewBy(D, PHOTO).slice(0, 1)],
  ] as [string, Person[]][]).filter(([, ps]) => ps.length > 0)
  const studio = D.studios[0]
  if (!stars.length && !lines.length && !D.castText) return null
  const name = (p: Person) => <button key={p.name} type="button" data-nav data-pill onClick={() => D.openPerson(p)} className="cn-bill-name"><bdi>{p.name}</bdi></button>
  return (
    <div data-nav-group aria-label={t("cn.detail.credits")} role="group" className="cn-bill">
      {stars.length > 0 ? <div className="cn-bill-stars">{stars.map(name)}</div> : D.castText && <p dir="auto" className="cn-bill-stars">{D.castText}</p>}
      {(lines.length > 0 || studio) && (
        <p className="cn-bill-run">
          {studio && <><span dir="auto" className="cn-bill-name cn-bill-plain">{studio}</span> <span className="cn-bill-role">{t("cn.detail.presents")}</span> </>}
          {lines.map(([role, ps], i) => (
            <Fragment key={role}>{i > 0 && <span aria-hidden className="cn-bill-sep" />}<span className="cn-bill-role">{role}</span> {ps.map((p, j) => <Fragment key={p.name}>{j > 0 && <span className="cn-bill-role"> & </span>}{name(p)}</Fragment>)}</Fragment>
          ))}
        </p>
      )}
    </div>
  )
}

/** Season chips, then the season as a running order: big italic number, title, length / air date, plot, still at the end. OK plays, (i) opens its details. */
function Episodes({ D, onInfo }: { D: D; onInfo: (e: Episode) => void }) {
  const t = useT()
  const { seasons, season, shown, loading } = D
  const seen = shown.filter((e) => D.watched(e.item)).length
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {seasons.length > 1 && (
          <div data-nav-group="memory" className="no-scrollbar flex max-w-full gap-1 overflow-x-auto p-1 -m-1">
            {seasons.map((x) => <button key={x} type="button" data-nav data-pill aria-pressed={x === season} onClick={() => D.setSeason(x)} className="cn-chip">{t("gtv.detail.season", { n: x })}</button>)}
          </div>
        )}
        {shown.length > 0 && <span className="cn-meta">{t("gtv.detail.seasonSeen", { seen: fmt.number(seen), total: fmt.number(shown.length) })}</span>}
      </div>
      {season !== null && shown.length ? (
        <ol className="cn-eps">{shown.map((e) => <EpRow key={e.id} e={e} D={D} onInfo={() => onInfo(e)} />)}</ol>
      ) : loading ? (
        <div aria-hidden className="mt-4 space-y-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skel h-20 w-full" />)}</div>
      ) : <p className="mt-4 text-muted-foreground">{t("gtv.detail.noEpisodes")}</p>}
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
    <li data-nav-group className={cn("cn-ep", e.missing && "opacity-60")}>
      <button type="button" data-nav data-pill onClick={() => D.playEp(e)} aria-current={current ? "true" : undefined} aria-disabled={e.missing || undefined}
        aria-label={`${e.missing ? "" : t("pages.episode.play")} ${t("pages.episode.code", { s: e.season, e: e.num })} ${e.title}`} className="cn-ep-main">
        <span aria-hidden className="cn-ep-n">{num(e.num)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span dir="auto" className="cn-ep-t">{e.title}</span>
            {current && !seen && <span className="cn-ep-now">{t(D.resuming ? "gtv.detail.continueEpisode" : "gtv.detail.upNext")}</span>}
            {seen && <Check aria-label={t("hooks.detail.watched")} className="size-4 shrink-0 text-accent-blue" />}
          </span>
          {sub && <span className="cn-meta block truncate">{sub}</span>}
          {plot && <span dir="auto" className="cn-ep-plot">{plot}</span>}
          {pct > 0 && !seen && <span aria-hidden dir="ltr" className="mt-2 block h-[2px] w-40 max-w-full bg-[var(--fg-10)]"><span className="block h-full bg-accent-blue" style={{ width: `${pct}%` }} /></span>}
        </span>
        {e.item.logo && <span aria-hidden className="cn-ep-still"><img src={e.item.logo} alt="" loading="lazy" decoding="async" className="size-full object-cover" /></span>}
      </button>
      <RoundButton label={t("gtv.detail.epInfo")} title={t("gtv.detail.epInfo")} onClick={onInfo} className="cn-icon-btn shrink-0"><Info /></RoundButton>
    </li>
  )
}

/** Details: tagline, full plot, awards, next episode, where to watch; the facts table beside it. */
function Details({ D }: { D: D }) {
  const t = useT()
  const { lang } = useLang()
  const { item, isSeries, stream, plot } = D
  if (!item) return null
  const names = (type: "language" | "region", codes: string[]) => codes.map((c) => { try { const n = new Intl.DisplayNames([lang], { type }).of(c); return n && n !== c ? n : c } catch { return c } }).join(", ")
  const src = D.alternatives.find((a) => a.item.id === D.selected?.id)?.source
  const gb = stream.size ? `${fmt.number(Math.round(stream.size / 1e8) / 10)} GB` : ""
  const rows: [string, ReactNode][] = [
    [t(isSeries ? "gtv.detail.network" : "gtv.detail.studio"), D.studios.slice(0, 2).join(", ")],
    [t("gtv.detail.original"), D.original],
    [t("gtv.detail.status"), D.status],
    [t("gtv.detail.language"), D.languages.length ? names("language", D.languages) : ""],
    [t("gtv.detail.country"), D.countries.length ? names("region", D.countries) : ""],
    [t("gtv.detail.category"), item.group && <button type="button" data-nav data-pill onClick={() => D.openCategory()} className="cn-link -ms-2">{item.group}</button>],
    [t("gtv.detail.video"), [stream.res, stream.video].filter(Boolean).join(" · ")],
    [t("gtv.detail.audio"), [stream.audio, stream.ch, stream.langs?.length ? names("language", stream.langs) : ""].filter(Boolean).join(" · ")],
    [t("gtv.detail.format"), [stream.box, gb].filter(Boolean).join(" · ")],
    [t("gtv.detail.source"), src?.name],
    [t("gtv.detail.added"), stream.added ? fmt.date(new Date(stream.added * 1000), DAY) : ""],
  ]
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        {D.tagline && <p dir="auto" className="cn-tagline">{D.tagline}</p>}
        {plot && <p dir="auto" className="mt-3 max-w-3xl text-base leading-relaxed text-foreground/85">{plot}</p>}
        <Awards text={D.awards} className="mt-4" />
        {D.next && <p className="mt-4 text-base text-foreground/80">{t("gtv.detail.next", { code: t("pages.episode.code", { s: D.next.s, e: D.next.e }), date: fmt.date(new Date(`${D.next.air}T12:00:00`), DAY) })}</p>}
        <WhereToWatch avail={D.avail} className="mt-6" />
      </div>
      <Rows rows={rows} className="cn-facts-table" />
    </div>
  )
}
