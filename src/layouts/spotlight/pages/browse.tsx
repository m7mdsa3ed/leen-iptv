import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { Card } from "@/components/gtv"
import { Chips, Empty, Shell, VGrid, Pending, useCardFlags } from "@/components/tv/ui"
import { BrowseFilters } from "@/components/tv/filter-bar"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { KEY } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"

/** Spotlight Movies / Shows: a display page head (title + count), the category chips and the filter dock, then one poster grid. Same hook as every layout. */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, isLocked, canLock, toggleLock: toggle, open, page } = useBrowse(kind)
  const mode = useMode()
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const t = useT()
  const pending = useKindPending(kind)
  const title = t(kind === "movie" ? "nav.movies" : "nav.shows")
  const minW = mode === "tv" ? 240 : mode === "mobile" ? 105 : 175
  return (
    <Shell page={page} title={title}>
      {status !== "ready" || pending ? <Pending shape="posters" bar minW={minW} /> : (
        // one tree whether or not anything matches: a different root would remount the filter input mid-typing
        <VGrid items={list} className="under-top" minW={minW} label={56} resetKey={listKey} busy={switching}
          render={(i: Item) => <Card key={i.id} fluid item={i} pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<>
            <div className="sp-page-head"><h2 className="sp-page-title">{title}</h2><span className="sp-count">{fmt.plural("sp.count.titles", list.length)}</span></div>
            <Chips cat auto count={count} items={[ALL, ...(count(CONT) || g === CONT ? [CONT] : []), FAV, ...groups, ...genrePills]} active={g} locked={isLocked} opens={opensPage} onPick={pick}
              onKey={(e, c) => { if (e.keyCode === KEY.yellow) toggle(c) }}
              onCtx={(e, c) => { if (mode !== "tv" && canLock && c !== CONT && c !== FAV && c !== ALL) { e.preventDefault(); toggle(c) } }} />
            <BrowseFilters kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} />
            {!list.length && !switching && <div className="h-[50vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>}
          </>} />
      )}
    </Shell>
  )
}
