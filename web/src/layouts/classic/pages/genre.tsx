import { Card, Pill, SkelGrid } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { useGenre } from "@/layouts/hooks/use-genre"
import { SourceFilter } from "../../common/source-ui"
import { fmt, useT } from "@/lib/i18n"
import { PageHead } from "../parts"

/** A genre (Drama, Comedy...) as a page: popular titles of that genre from the metadata provider that exist in your catalog,
 *  plus any of your own categories named like it (pills in the head). Route id = `${kind}|${genre}`. */
export default function GenrePage({ id }: { id: string }) {
  const t = useT()
  const { kind, genre, status, items, available, loading, unknown, hasMore, more, related, back, pct, open, openCategory, openSettings } = useGenre(id)
  const flags = useCardFlags()
  // one tree for results, loading and the empty states: a different root would remount the focused "Find more" pill when its results arrive
  const empty = !(available && items.length)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={genre}>
      {status !== "ready" ? <Pending /> : (
        <VGrid items={available ? items : []} className="under-top" render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<div className="cl-browse">
            <PageHead back={back} eyebrow={t("gtv.genre.eyebrow")} title={genre}
              sub={available ? fmt.plural(kind === "movie" ? "gtv.genre.countMovies" : "gtv.genre.countSeries", items.length) : t("gtv.genre.fromTmdb")}
              end={(related.length > 0 || (available && hasMore)) && <>
                {related.map((g) => <Pill key={g} onClick={() => openCategory(g)}>{g}</Pill>)}
                {available && hasMore && <Pill variant="primary" disabled={loading} onClick={() => void more()}>{loading ? t("gtv.genre.searching") : t("gtv.genre.findMore")}</Pill>}
              </>} />
            <SourceFilter />
            {empty && (
              <div className="h-[50vh] overflow-hidden">
                {!available ? (
                  <Empty>
                    <div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center">
                      <p>{t("gtv.genre.needKey", { genre })}</p>
                      <Pill variant="primary" data-autofocus="" onClick={() => openSettings()}>{t("gtv.genre.openSettings")}</Pill>
                    </div>
                  </Empty>
                ) : loading ? <SkelGrid /> : (
                  <Empty>{unknown ? t(kind === "movie" ? "gtv.genre.unknownMovie" : "gtv.genre.unknownSeries", { genre }) : hasMore ? t("gtv.genre.noneYet") : t("gtv.genre.noneInLibrary")}</Empty>
                )}
              </div>
            )}
          </div>} />
      )}
    </Shell>
  )
}
