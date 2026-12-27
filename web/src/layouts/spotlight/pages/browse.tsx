import { useState } from "react"
import { SlidersHorizontal } from "lucide-react"
import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { Card } from "@/components/gtv"
import { Empty, Shell, VGrid, Pending, groupLabel, useCardFlags } from "@/components/tv/ui"
import { BrowseFilters } from "@/components/tv/filter-bar"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { Cats, useSideCats } from "../cats"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"

/** Spotlight Movies / Shows: the page's title and its categories in a column at the side (../cats), beside one poster grid under the open category's name and count.
    Categories = Bar, and narrow windows: the title and count, the strip, then the grid. Search, sort and filters stay folded behind the Filters button until they are
    asked for or narrow the list. Same hook as every layout. */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, open, page } = useBrowse(kind)
  const mode = useMode()
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const t = useT()
  const pending = useKindPending(kind)
  const side = useSideCats()
  const [tools, setTools] = useState(false)
  const showTools = tools || refined // a picked source says so in the bar
  const title = t(kind === "movie" ? "nav.movies" : "nav.shows")
  const minW = mode === "tv" ? 190 : mode === "mobile" ? 105 : 160
  const items = [...(count(CONT) || g === CONT ? [CONT] : []), FAV, ALL, ...groups, ...genrePills]
  const ready = status === "ready" && !pending
  const strip = <Cats kind={kind} title={title} items={ready ? items : []} active={g} onPick={pick} opens={opensPage} side={side} />
  const main = !ready ? <Pending shape="posters" bar={!side} minW={minW} /> : (
    // one tree whether or not anything matches: a different root would remount the filter input mid-typing
    <VGrid items={list} className="under-top" minW={minW} label={56} resetKey={listKey} busy={switching}
      render={(i: Item) => <Card key={i.id} fluid item={i} pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
      head={<>
        <div className={side ? "sp-list-head" : "sp-page-head"}>{side ? <h3 dir="auto" className="sp-list-title">{groupLabel(g, t)}</h3> : <h2 className="sp-page-title">{title}</h2>}<span className="sp-count">{fmt.plural("sp.count.titles", list.length)}</span>
          <button type="button" data-nav data-pill aria-expanded={showTools} onClick={() => setTools((x) => !x)} className="sp-cat sp-head-act"><SlidersHorizontal aria-hidden />{t("gtv.filters.title")}</button></div>
        {!side && strip}
        {showTools && <BrowseFilters barSources kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} />}
        {!list.length && !switching && <div className="h-[50vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>}
      </>} />
  )
  return <Shell page={page} title={title}>{side ? <div className="sp-split">{strip}<div className="sp-split-main">{main}</div></div> : main}</Shell>
}
