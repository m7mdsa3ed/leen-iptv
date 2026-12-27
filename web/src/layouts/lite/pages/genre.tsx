import { Empty, Shell, VList, useCardFlags } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useGenre } from "@/layouts/hooks/use-genre"
import { fmt, useT } from "@/lib/i18n"
import { Head, Loading, TitleRow, useRowH } from "../ui"

/** Lite genre page: popular titles of a TMDB genre found in the library, as a list; your categories named like it as text keys; Find more. Route id = `${kind}|${genre}`. */
export default function GenrePage({ id }: { id: string }) {
  const t = useT()
  const { kind, genre, status, items, available, loading, unknown, hasMore, more, related, back, pct, open, openCategory, openSettings } = useGenre(id)
  const flags = useCardFlags()
  const rowH = useRowH()
  const shown = available ? items : []
  const empty = !shown.length
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={genre}>
      {status !== "ready" ? <Loading /> : (
        <VList items={shown} rowH={rowH} className="under-top lt-vlist"
          render={(i) => <TitleRow item={i} onOpen={open} pct={pct(i) || undefined} fav={flags.fav(i)} locked={flags.locked(i)} />}
          head={(
            <div className="lt-vhead">
              <Head back={back} kicker={t("lt.genre.kicker")} title={genre} count={available ? fmt.plural(kind === "movie" ? "gtv.genre.countMovies" : "gtv.genre.countSeries", items.length) : t("gtv.genre.fromTmdb")} />
              {(related.length > 0 || (available && hasMore)) && (
                <div data-nav-group className="lt-toolbar">
                  {related.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => openCategory(g)} className="lt-btn"><bdi>{g}</bdi></button>)}
                  {available && hasMore && <button type="button" data-nav data-pill data-primary disabled={loading} onClick={() => void more()} className="lt-btn lt-btn-main ms-auto">{loading ? t("gtv.genre.searching") : t("gtv.genre.findMore")}</button>}
                </div>
              )}
              <SourceFilter />
              {empty && (
                <div className="h-[40vh]">
                  {!available ? (
                    <Empty><div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center"><p>{t("gtv.genre.needKey", { genre })}</p><button type="button" data-nav data-pill data-primary data-autofocus="" onClick={() => openSettings()} className="lt-btn lt-btn-main">{t("gtv.genre.openSettings")}</button></div></Empty>
                  ) : loading ? <Empty>{t("gtv.genre.searching")}</Empty> : (
                    <Empty>{unknown ? t(kind === "movie" ? "gtv.genre.unknownMovie" : "gtv.genre.unknownSeries", { genre }) : hasMore ? t("gtv.genre.noneYet") : t("gtv.genre.noneInLibrary")}</Empty>
                  )}
                </div>
              )}
            </div>
          )} />
      )}
    </Shell>
  )
}
