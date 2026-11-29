import { useState } from "react"
import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { Card } from "@/components/gtv"
import { Chips, Empty, Shell, VGrid, Pending, useCardFlags } from "@/components/tv/ui"
import { BrowseFilters } from "@/components/tv/filter-bar"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { useCatalog, useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { KEY } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"
import { Head, Pane, Split, useCaption, useTile } from "../ui"

/** Mosaic Movies / Shows: page head, category strip and filter dock over a dense poster wall; the pane follows the focused poster. Same hook as every layout. */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const { status, groups, genrePills, g, pick, opensPage, switching, listKey, list, cats, toggleCat, clearCats, refined, q, setQ, sort, setSort, sorts, pct, isLocked, canLock, toggleLock: toggle, open, page } = useBrowse(kind)
  const mode = useMode()
  const count = useGroupCount(kind)
  const flags = useCardFlags()
  const t = useT()
  const pending = useKindPending(kind)
  const byId = useCatalog((s) => s.byId)
  const [pin, setPin] = useState<string>()
  const title = t(kind === "movie" ? "nav.movies" : "nav.shows")
  const minW = useTile()
  const caption = useCaption()
  const item = (pin ? byId.get(pin) : undefined) ?? list[0]
  return (
    <Shell page={page} title={title}>
      {status !== "ready" || pending ? <Pending shape="posters" bar minW={minW} /> : (
        <Split onPin={setPin} pane={<Pane item={item} />}>
          {/* one tree whether or not anything matches: a different root would remount the filter input mid-typing */}
          <VGrid items={list} className="under-top mo-grid" minW={minW} label={caption} resetKey={listKey} busy={switching}
            render={(i: Item) => <Card key={i.id} fluid item={i} pct={pct(i)} sub={i.year ? fmt.digits(i.year) : undefined} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<>
              <Head kicker={t("mo.kicker.library")} title={title} count={fmt.plural("mo.count.titles", list.length)} />
              <Chips cat auto count={count} items={[ALL, ...(count(CONT) || g === CONT ? [CONT] : []), FAV, ...groups, ...genrePills]} active={g} locked={isLocked} opens={opensPage} onPick={pick}
                onKey={(e, c) => { if (e.keyCode === KEY.yellow) toggle(c) }}
                onCtx={(e, c) => { if (mode !== "tv" && canLock && c !== CONT && c !== FAV && c !== ALL) { e.preventDefault(); toggle(c) } }} />
              <div className="mo-dock"><BrowseFilters kind={kind} q={q} setQ={setQ} sort={sort} setSort={setSort} sorts={sorts} cats={cats} toggleCat={toggleCat} clearCats={clearCats} label={t("gtv.browse.filter")} shown={refined || g !== ALL ? list.length : undefined} /></div>
              {!list.length && !switching && <div className="h-[50vh]"><Empty>{q.trim() ? t("gtv.browse.noMatch") : t("gtv.browse.empty")}</Empty></div>}
            </>} />
        </Split>
      )}
    </Shell>
  )
}
