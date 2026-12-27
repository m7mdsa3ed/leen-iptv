import { useState } from "react"
import { ChevronsUpDown, Search } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Card } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { TextInput } from "@/components/tv/text-input"
import { SourceFilter } from "../../common/source-ui"
import { useCatalog, useKindPending } from "@/lib/catalog"
import { useCategory } from "@/layouts/hooks/use-category"
import { fmt, useT } from "@/lib/i18n"
import { Head, Pane, Split, useCaption, useTile } from "../ui"

/** Mosaic category page: head (kind kicker, category, count), a filter field + Sort picker, the wall and the pane. Route id = `${kind}|${category}`. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const byId = useCatalog((s) => s.byId)
  const [pin, setPin] = useState<string>()
  const minW = useTile()
  const caption = useCaption()
  const sortLabel = sorts.find(([s]) => s === sort)?.[1] ?? sorts[0]?.[1] ?? ""
  const item = (pin ? byId.get(pin) : undefined) ?? items[0]
  const head = (<>
    <Head kicker={t(kind === "movie" ? "nav.movies" : "nav.shows")} title={group} onBack={back}
      count={items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })} />
    <div data-nav-group className="mo-toolbar">
      <label className="mo-field"><Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} unstyled className="h-full min-w-0 flex-1 bg-transparent text-base outline-none [html[data-mode=mobile]_&]:text-[16px]" />
      </label>
      {sorts.length > 1 && (
        <ActionsMenu items={sorts.map(([s, l]) => ({ label: l, checked: s === sort, run: () => setSort(s) }))} trigger={(o) => (
          <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="mo-pick"><span className="mo-muted">{t("gtv.filters.sort")}</span>{sortLabel}<ChevronsUpDown aria-hidden className="size-4 opacity-60" /></button>
        )} />
      )}
    </div>
    <SourceFilter />
  </>)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group} sub>
      {status !== "ready" || pending ? <Pending shape="posters" minW={minW} /> : !ok ? null : (
        <Split onPin={setPin} pane={<Pane item={item} />}>
          <VGrid items={items} resetKey={sort} className="under-top mo-grid" minW={minW} label={caption}
            render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} sub={i.year ? fmt.digits(i.year) : undefined} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<>{head}{!items.length && <div className="h-[50vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}</>} />
        </Split>
      )}
    </Shell>
  )
}
