import { useState } from "react"
import { Card, Pill, SkelGrid } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useGenre } from "@/layouts/hooks/use-genre"
import { useCatalog } from "@/lib/catalog"
import { fmt, useT } from "@/lib/i18n"
import { Head, Pane, Split, useCaption, useTile } from "../ui"

/** Mosaic genre page: popular titles of a genre (TMDB) that are in the library, related categories, Find more; the wall + the pane. Route id = `${kind}|${genre}`. */
export default function GenrePage({ id }: { id: string }) {
  const t = useT()
  const { kind, genre, status, items, available, loading, unknown, hasMore, more, related, back, pct, open, openCategory, openSettings } = useGenre(id)
  const flags = useCardFlags()
  const byId = useCatalog((s) => s.byId)
  const [pin, setPin] = useState<string>()
  const minW = useTile()
  const caption = useCaption()
  const empty = !(available && items.length)
  const item = (pin ? byId.get(pin) : undefined) ?? (available ? items[0] : undefined)
  const head = (<>
    <Head kicker={t("mo.kicker.genre")} title={genre} onBack={back}
      count={available ? fmt.plural(kind === "movie" ? "gtv.genre.countMovies" : "gtv.genre.countSeries", items.length) : t("gtv.genre.fromTmdb")} />
    {(related.length > 0 || (available && hasMore)) && (
      <div data-nav-group className="mo-toolbar">
        {related.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => openCategory(g)} className="mo-chip">{g}</button>)}
        {available && hasMore && <Pill variant="primary" disabled={loading} onClick={() => void more()} className="mo-btn ms-auto">{loading ? t("gtv.genre.searching") : t("gtv.genre.findMore")}</Pill>}
      </div>
    )}
    <SourceFilter />
  </>)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={genre} sub>
      {status !== "ready" ? <Pending /> : (
        <Split onPin={setPin} pane={<Pane item={item} />}>
          <VGrid items={available ? items : []} className="under-top mo-grid" minW={minW} label={caption}
            render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} sub={i.year ? fmt.digits(i.year) : undefined} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<>{head}{empty && (
              <div className="h-[50vh] overflow-hidden">
                {!available ? (
                  <Empty><div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center"><p>{t("gtv.genre.needKey", { genre })}</p><Pill variant="primary" data-autofocus="" onClick={() => openSettings()} className="mo-btn">{t("gtv.genre.openSettings")}</Pill></div></Empty>
                ) : loading ? <SkelGrid /> : (
                  <Empty>{unknown ? t(kind === "movie" ? "gtv.genre.unknownMovie" : "gtv.genre.unknownSeries", { genre }) : hasMore ? t("gtv.genre.noneYet") : t("gtv.genre.noneInLibrary")}</Empty>
                )}
              </div>
            )}</>} />
        </Split>
      )}
    </Shell>
  )
}
