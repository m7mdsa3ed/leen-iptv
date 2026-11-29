import { useMemo } from "react"
import { Check, Heart, Play, RefreshCw } from "lucide-react"
import { Art, Pill, RoundButton } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { useCatalog } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useDetail } from "@/layouts/hooks/use-detail"
import type { Episode } from "@/lib/types"
import { Head, Note, NotForKids, Row, Tile, TONES, useKidFilter } from "../parts"

type D = ReturnType<typeof useDetail>

/** Kids Detail. A title this profile may not open (locked category, adult words) shows a friendly note instead, even by link. */
export default function Detail({ id }: { id: string }) {
  const kid = useKidFilter()
  const item = useCatalog((s) => s.byId.get(id))
  if (item && !kid.show(item)) return <NotForKids page={item.kind === "live" ? "live" : item.kind === "movie" ? "movies" : "series"} />
  return <Page id={id} />
}

/**
 * Big poster, the title, a short plot, ONE big Play (Keep watching when started) and a heart. Shows: season buttons, then the episodes as big
 * numbered tiles (a tick when watched, a bar when started). Then "More like this", only what the profile may open.
 */
function Page({ id }: { id: string }) {
  const t = useT()
  const D = useDetail(id)
  const kid = useKidFilter()
  const ready = useCatalog((s) => s.status === "ready")
  const mobile = useMode() === "mobile"
  const similar = useMemo(() => D.similar.filter(kid.show), [D.similar, kid])
  const { item, isSeries, poster } = D
  if (!item) return (
    <Shell page="home" title={t("common.loading")} sub>
      <div className="grid h-full place-items-center">{ready ? <Note title={t("common.notFound")} action={<Pill variant="primary" data-autofocus="" onClick={D.back} className="kd-big">{t("common.back")}</Pill>} /> : <RefreshCw role="status" aria-label={t("common.loading")} className="size-10 animate-spin text-muted-foreground" />}</div>
    </Shell>
  )
  const re = isSeries ? D.episodes[D.resumeIdx] : undefined
  const label = D.resuming ? t("kd.detail.keepWatching") : t("kd.play")
  const sub = isSeries && re ? t("kd.detail.episode", { n: fmt.number(re.num) }) : ""
  return (
    <Shell page={item.kind === "movie" ? "movies" : "series"} title={D.title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-12">
        {mobile && <Head title="" back={D.back} />}
        <section aria-label={D.title} className="kd-dhero">
          {poster && <div className="kd-dposter m-pop"><span className="kd-frame"><Art item={poster} className="rounded-[inherit]" /></span></div>}
          <div className="m-rise min-w-0 flex-1">
            {!mobile && <Head title="" back={D.back} />}
            <span className="kd-badge" data-tone={isSeries ? "grass" : "sun"}>{t(isSeries ? "kd.detail.show" : "kd.detail.movie")}</span>
            <h1 dir="auto" className="kd-dtitle">{D.title}</h1>
            {D.chips[0] && <p className="kd-line">{D.chips.slice(0, 2).join("  ·  ")}</p>}
            {D.plot && <p dir="auto" className="kd-plot">{D.plot}</p>}
            <div data-nav-group className="kd-actions">
              <Pill variant="primary" data-autofocus="" aria-busy={D.waiting || undefined} onClick={() => D.playMain()} className="kd-play">
                {D.waiting ? <RefreshCw className="animate-spin" /> : <Play className="fill-current" />}<span className="truncate">{label}</span>{sub && <span className="kd-play-sub">{sub}</span>}
              </Pill>
              <RoundButton label={t(D.fav ? "kd.unfav" : "kd.fav")} aria-pressed={D.fav} onClick={D.toggleFav} className="kd-heart"><Heart className={D.fav ? "fill-current" : undefined} /></RoundButton>
            </div>
            {D.error && <p role="alert" className="mt-3 text-destructive">{D.error}</p>}
          </div>
        </section>
        {isSeries && <Episodes D={D} />}
        {similar.length > 0 && <Row title={t("kd.detail.more")} tone="coral">{similar.map((i) => <Tile key={i.id} item={i} onOpen={D.open} />)}</Row>}
      </div>
    </Shell>
  )
}

/** Season buttons (only with more than one), then every playable episode of the season as a big numbered tile. */
function Episodes({ D }: { D: D }) {
  const t = useT()
  const shown = D.shown.filter((e) => !e.missing)
  return (
    <section className="kd-eps" aria-label={t("kd.detail.episodes")}>
      <h2 data-tone="sky" className="kd-row-head"><span aria-hidden className="kd-dot" />{t("kd.detail.episodes")}</h2>
      {D.seasons.length > 1 && (
        <div role="group" aria-label={t("kd.detail.seasons")} data-nav-group="memory" className="kd-chips no-scrollbar">
          {D.seasons.map((s, i) => (
            <button key={s} type="button" data-nav data-pill data-tone={TONES[i % TONES.length]} aria-pressed={s === D.season} onClick={() => D.setSeason(s)} className="kd-chip">
              {s === D.season && <Check aria-hidden className="size-5" />}{t("kd.detail.season", { n: fmt.number(s) })}
            </button>
          ))}
        </div>
      )}
      {shown.length ? (
        <div data-nav-group className="kd-ep-grid">
          {shown.map((e, i) => <EpTile key={e.id} e={e} D={D} tone={TONES[i % TONES.length]} />)}
        </div>
      ) : D.loading ? (
        <div aria-hidden className="kd-ep-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skel kd-ep-skel" />)}</div>
      ) : <Note title={t("kd.detail.noEpisodes")} />}
    </section>
  )
}

function EpTile({ e, D, tone }: { e: Episode; D: D; tone: string }) {
  const t = useT()
  const seen = D.watched(e.item)
  const pct = D.pct(e.item)
  const now = D.episodes[D.resumeIdx]?.id === e.id
  return (
    <button type="button" data-nav data-pill data-tone={tone} aria-current={now ? "true" : undefined} onClick={() => D.playEp(e)}
      aria-label={`${t("kd.detail.episode", { n: fmt.number(e.num) })} ${e.title}${seen ? `, ${t("kd.detail.watched")}` : ""}`} className={cn("kd-ep", seen && "kd-ep-seen")}>
      <span aria-hidden className="kd-ep-n">{fmt.number(e.num)}</span>
      <span dir="auto" className="kd-ep-title">{e.title}</span>
      {seen && <span aria-hidden className="kd-ep-tick"><Check /></span>}
      {pct > 0 && !seen && <span dir="ltr" aria-hidden className="kd-tile-bar"><span style={{ width: `${pct}%` }} /></span>}
    </button>
  )
}
