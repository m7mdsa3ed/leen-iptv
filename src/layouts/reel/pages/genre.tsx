import { useMemo } from "react"
import { ArrowLeft } from "lucide-react"
import { Card, Pill, RoundButton, SkelGrid } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useGenre } from "@/layouts/hooks/use-genre"
import { isTv, useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { useTitleActions } from "../../home-data"
import { Head, Stage, StageSkel, ViewToggle, useReel, useReelView, type ReelRow } from "../ui"

/** Reel genre page (route id `${kind}|${genre}`): popular titles of the genre (TMDB) found in the library as one reel row, your categories named
    like it and Find more in the toolbar; Grid = the poster grid. No TMDB key / nothing found = the explanation instead of the stage. */
export default function GenrePage({ id }: { id: string }) {
  const t = useT()
  const mode = useMode()
  const { kind, genre, status, items, available, loading, unknown, hasMore, more, related, back, pct, open, openCategory, openSettings } = useGenre(id)
  const flags = useCardFlags()
  const view = useReelView((s) => s.v)
  const acts = useTitleActions()
  const list = available ? items : []
  const rows = useMemo<ReelRow[]>(() => [{ key: "genre", title: genre, items: list }], [genre, list])
  const reel = useReel(rows, genre)
  const toolbar = (
    <div className="rl-toolbar">
      <Head eyebrow={t("rl.genre.kicker")} title={genre} count={available ? fmt.plural(kind === "movie" ? "gtv.genre.countMovies" : "gtv.genre.countSeries", items.length) : t("gtv.genre.fromTmdb")}>
        {list.length > 0 && <ViewToggle />}
      </Head>
      {(!isTv || related.length > 0 || (available && hasMore)) && (
        <div data-nav-group className="rl-tools">
          {!isTv && <RoundButton label={t("gtv.back")} onClick={back} className="rl-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
          {related.map((g) => <button key={g} type="button" data-nav data-pill onClick={() => openCategory(g)} className="rl-chip">{g}</button>)}
          {available && hasMore && <Pill disabled={loading} onClick={() => void more()} className="rl-ghost ms-auto">{loading ? t("gtv.genre.searching") : t("gtv.genre.findMore")}</Pill>}
        </div>
      )}
      <SourceFilter />
    </div>
  )
  const empty = (
    <div className="h-[44vh] overflow-hidden">
      {!available ? (
        <Empty><div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center"><p>{t("gtv.genre.needKey", { genre })}</p><Pill variant="primary" data-autofocus="" onClick={() => openSettings()} className="rl-play">{t("gtv.genre.openSettings")}</Pill></div></Empty>
      ) : loading ? <SkelGrid /> : (
        <Empty>{unknown ? t(kind === "movie" ? "gtv.genre.unknownMovie" : "gtv.genre.unknownSeries", { genre }) : hasMore ? t("gtv.genre.noneYet") : t("gtv.genre.noneInLibrary")}</Empty>
      )}
    </div>
  )
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={genre} sub>
      {status !== "ready" ? (view === "reel" ? <StageSkel /> : <Pending />)
        : view === "grid" || !reel.item ? (
          <VGrid items={list} className="under-top rl-grid" minW={mode === "tv" ? 220 : undefined} render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<>{toolbar}{!list.length && empty}</>} />
        ) : <Stage reel={reel} acts={acts} label={genre} top={toolbar} />}
    </Shell>
  )
}
