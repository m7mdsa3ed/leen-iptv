import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { Chips, Empty, Shell, VList, useCardFlags } from "@/components/tv/ui"
import { BrowseFilters } from "@/components/tv/filter-bar"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { KEY } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"
import { Head, Loading, TitleRow, useRowH, useTopOn } from "../ui"

/**
 * Lite Movies / Shows: a head (title + count), the category chips, the shared filter dock, then ONE virtualised list of rows
 * (thumbnail, title, year / rating / category). No rails: All shows the same sample the rails would, as a list.
 */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, isLocked, canLock, toggleLock: toggle, open, page } = useBrowse(kind)
  const mode = useMode()
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const t = useT()
  const pending = useKindPending(kind)
  const rowH = useRowH()
  const ref = useTopOn(listKey)
  const title = t(kind === "movie" ? "lt.tab.movies" : "lt.tab.shows")
  return (
    <Shell page={page} title={title}>
      {status !== "ready" || pending ? <Loading /> : (
        <div ref={ref} className="h-full">
          <VList items={list} rowH={rowH} className={switching ? "under-top lt-vlist lt-dim" : "under-top lt-vlist"}
            render={(i: Item) => <TitleRow item={i} onOpen={open} pct={pct(i)} fav={flags.fav(i)} locked={flags.locked(i)} />}
            head={(
              <div className="lt-vhead">
                <Head title={title} count={fmt.plural("lt.count.titles", list.length)} />
                <Chips cat auto count={count} items={[ALL, ...(count(CONT) || g === CONT ? [CONT] : []), FAV, ...groups, ...genrePills]} active={g} locked={isLocked} opens={opensPage} onPick={pick}
                  onKey={(e, c) => { if (e.keyCode === KEY.yellow) toggle(c) }}
                  onCtx={(e, c) => { if (mode !== "tv" && canLock && c !== CONT && c !== FAV && c !== ALL) { e.preventDefault(); toggle(c) } }} />
                <BrowseFilters kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} />
                {!list.length && !switching && <div className="h-[40vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>}
              </div>
            )} />
        </div>
      )}
    </Shell>
  )
}
