import { ArrowLeft } from "lucide-react"
import { Card, Pill, RoundButton, SkelGrid } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useGenre } from "@/layouts/hooks/use-genre"
import { isTv, useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"

/** Channel genre page: popular titles of a genre (TMDB) that are in the library, your categories named like it as chips, Find more. Route id = `${kind}|${genre}`. */
export default function GenrePage({ id }: { id: string }) {
  const t = useT()
  const mode = useMode()
  const { kind, genre, status, items, available, loading, unknown, hasMore, more, related, back, pct, open, openCategory, openSettings } = useGenre(id)
  const flags = useCardFlags()
  const empty = !(available && items.length)
  const minW = mode === "tv" ? 200 : mode === "mobile" ? 96 : 140
  const head = (<>
    <div className="ch-head m-rise">
      {!isTv && <RoundButton label={t("gtv.back")} onClick={back} className="ch-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <span className="ch-eyebrow">{t("ch.genre.kicker")}</span>
      <h2 dir="auto" className="ch-title min-w-0">{genre}</h2>
      <span className="ch-count">{available ? fmt.plural(kind === "movie" ? "gtv.genre.countMovies" : "gtv.genre.countSeries", items.length) : t("gtv.genre.fromTmdb")}</span>
    </div>
    {(related.length > 0 || (available && hasMore)) && (
      <div data-nav-group className="ch-toolbar">
        {related.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => openCategory(g)} className="ch-chip">{g}</button>)}
        {available && hasMore && <Pill variant="primary" disabled={loading} onClick={() => void more()} className="ch-go ms-auto">{loading ? t("gtv.genre.searching") : t("gtv.genre.findMore")}</Pill>}
      </div>
    )}
    <SourceFilter />
  </>)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={genre}>
      {status !== "ready" ? <Pending /> : (
        <VGrid items={available ? items : []} minW={minW} label={48} className="under-top" render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<>{head}{empty && (
            <div className="h-[50vh] overflow-hidden">
              {!available ? (
                <Empty><div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center"><p>{t("gtv.genre.needKey", { genre })}</p><Pill variant="primary" data-autofocus="" onClick={() => openSettings()}>{t("gtv.genre.openSettings")}</Pill></div></Empty>
              ) : loading ? <SkelGrid /> : (
                <Empty>{unknown ? t(kind === "movie" ? "gtv.genre.unknownMovie" : "gtv.genre.unknownSeries", { genre }) : hasMore ? t("gtv.genre.noneYet") : t("gtv.genre.noneInLibrary")}</Empty>
              )}
            </div>
          )}</>} />
      )}
    </Shell>
  )
}
