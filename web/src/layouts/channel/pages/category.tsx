import { ArrowLeft, ChevronsUpDown, Search } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Card, RoundButton } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { TextInput } from "@/components/tv/text-input"
import { SourceFilter } from "../../common/source-ui"
import { useKindPending } from "@/lib/catalog"
import { useCategory } from "@/layouts/hooks/use-category"
import { isTv, useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"

/** Channel category page: a slim head (kind, name, count), a toolbar (filter field + Sort), then a dense poster grid. Route id = `${kind}|${category}`. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const mode = useMode()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const sortLabel = sorts.find(([s]) => s === sort)?.[1] ?? sorts[0]?.[1] ?? ""
  const minW = mode === "tv" ? 200 : mode === "mobile" ? 96 : 140
  const head = (<>
    <div className="ch-head m-rise">
      {!isTv && <RoundButton label={t("gtv.back")} onClick={back} className="ch-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <span className="ch-eyebrow">{t(kind === "movie" ? "ch.tab.movies" : "ch.tab.shows")}</span>
      <h2 dir="auto" className="ch-title min-w-0">{group}</h2>
      <span className="ch-count">{items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })}</span>
    </div>
    <div data-nav-group className="ch-toolbar">
      <label className="ch-search"><Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} unstyled className="h-full min-w-0 flex-1 bg-transparent text-base outline-none [html[data-mode=mobile]_&]:text-[16px]" />
      </label>
      {sorts.length > 1 && (
        <ActionsMenu items={sorts.map(([s, l]) => ({ label: l, checked: s === sort, run: () => setSort(s) }))} trigger={(o) => (
          <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="ch-pick"><span className="text-muted-foreground">{t("gtv.filters.sort")}</span>{sortLabel}<ChevronsUpDown aria-hidden className="size-4 opacity-60" /></button>
        )} />
      )}
    </div>
    <SourceFilter />
  </>)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group}>
      {status !== "ready" || pending ? <Pending shape="posters" minW={minW} /> : !ok ? null : (
        <VGrid items={items} resetKey={sort} minW={minW} label={48} className="under-top" render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<>{head}{!items.length && <div className="h-[50vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}</>} />
      )}
    </Shell>
  )
}
