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
import { PageHead } from "../parts"

/** Classic Movies / Shows: a display head (kind + title count), the category tabs (square, underlined: classic/layout.css) and the filter dock over one poster grid. */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, isLocked, canLock, toggleLock: toggle, open, kindLabel, page } = useBrowse(kind)
  const mode = useMode()
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const t = useT()
  const pending = useKindPending(kind)
  const minW = mode === "tv" ? 250 : mode === "mobile" ? 105 : 180
  return (
    <Shell page={page} title={kindLabel}>
      {status !== "ready" || pending ? <Pending shape="posters" bar minW={minW} /> : (
        // one tree whether or not anything matches: a different root would remount the filter input mid-typing
        <VGrid items={list} className="under-top" minW={minW} label={56} resetKey={listKey} busy={switching}
          render={(i: Item) => <Card key={i.id} fluid item={i} pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<div className="cl-browse">
            {mode !== "mobile" && <PageHead eyebrow={t("gtv.shell.library")} title={kindLabel} sub={fmt.plural("gtv.category.count", list.length)} />}
            <Chips cat auto count={count} items={[ALL, ...(count(CONT) || g === CONT ? [CONT] : []), FAV, ...groups, ...genrePills]} active={g} locked={isLocked} opens={opensPage} onPick={pick}
              onKey={(e, c) => { if (e.keyCode === KEY.yellow) toggle(c) }}
              onCtx={(e, c) => { if (mode !== "tv" && canLock && c !== CONT && c !== FAV && c !== ALL) { e.preventDefault(); toggle(c) } }} />
            <BrowseFilters kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} />
            {!list.length && !switching && <div className="h-[50vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>}
          </div>} />
      )}
    </Shell>
  )
}
