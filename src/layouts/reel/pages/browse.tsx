import { useMemo } from "react"
import { ALL, CONT, FAV, useContinue, useGroupCount } from "@/components/tv/groups"
import { Card } from "@/components/gtv"
import { Chips, Empty, Shell, VGrid, Pending, useCardFlags } from "@/components/tv/ui"
import { BrowseFilters } from "@/components/tv/filter-bar"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { KEY } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"
import { useTitleActions } from "../../home-data"
import { Head, Stage, StageSkel, ViewToggle, useReel, useReelView, type ReelRow } from "../ui"

/**
 * Reel Movies / Shows. Reel view (default): the stage walks the library. Untouched "All" = one row per category (Up/Down = next category),
 * Continue watching and Watchlist first; a picked category, a query, a filter or another order = ONE row of that list. The toolbar (title,
 * category chips, filter dock, Reel / Grid toggle) lies over the top of the stage; Up from the first row reaches it. Grid view: the same
 * toolbar over a virtualised poster grid. Same hook as every layout.
 */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const B = useBrowse(kind)
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, rails, favorites, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, isLocked, canLock, toggleLock: toggle, open, page } = B
  const t = useT()
  const mode = useMode()
  const view = useReelView((s) => s.v)
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const acts = useTitleActions()
  const title = t(kind === "movie" ? "nav.movies" : "nav.shows")
  const cont = useContinue(kind)
  const rows = useMemo<ReelRow[]>(() => {
    if (g !== ALL || refined) return [{ key: `g:${g}`, title: g === ALL ? title : g === CONT ? t("common.continueWatching") : g === FAV ? t("gtv.home.watchlist") : g, items: list }]
    return [
      { key: "cont", title: t("common.continueWatching"), items: cont.slice(0, 20) },
      { key: "favs", title: t("gtv.home.watchlist"), items: favorites.slice(0, 20) },
      ...rails.map(([c, items]) => ({ key: `c:${c}`, title: c, items: items as Item[] })),
    ]
  }, [g, refined, list, rails, favorites, cont, title, t])
  const reel = useReel(rows, listKey)
  const minW = mode === "tv" ? 220 : mode === "mobile" ? 105 : 170

  const toolbar = (
    <>
      <Head title={title} count={fmt.plural("rl.count.titles", list.length)}><ViewToggle /></Head>
      <Chips cat auto={view === "grid"} count={count} items={[ALL, ...(count(CONT) || g === CONT ? [CONT] : []), FAV, ...groups, ...genrePills]} active={g} locked={isLocked} opens={opensPage} onPick={pick}
        onKey={(e, c) => { if (e.keyCode === KEY.yellow) toggle(c) }}
        onCtx={(e, c) => { if (mode !== "tv" && canLock && c !== CONT && c !== FAV && c !== ALL) { e.preventDefault(); toggle(c) } }} />
      <BrowseFilters kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} />
    </>
  )
  const none = !list.length && !switching && <div className="h-[44vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>

  return (
    <Shell page={page} title={title}>
      {status !== "ready" || pending ? (view === "reel" ? <StageSkel /> : <Pending shape="posters" bar minW={minW} />)
        : view === "grid" || !reel.item ? (
          <VGrid items={list} className="under-top rl-grid" minW={minW} label={56} resetKey={listKey} busy={switching}
            render={(i: Item) => <Card key={i.id} fluid item={i} pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<div className="rl-toolbar">{toolbar}{none}</div>} />
        ) : <Stage reel={reel} acts={acts} label={title} top={<div className="rl-toolbar">{toolbar}</div>} />}
    </Shell>
  )
}
