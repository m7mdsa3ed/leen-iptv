import { ArrowLeft, Search } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Card, RoundButton } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { TextInput } from "@/components/tv/text-input"
import { SourceFilter } from "../../common/source-ui"
import { useKindPending } from "@/lib/catalog"
import { useCategory } from "@/layouts/hooks/use-category"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { ChevronsUpDown } from "lucide-react"

/** Spotlight category page: a big title header with the count, then a toolbar (filter field + Sort picker) and the poster grid. Route id = `${kind}|${category}`. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const sortLabel = sorts.find(([s]) => s === sort)?.[1] ?? sorts[0]?.[1] ?? ""
  const head = (<>
    <div className="sp-page-head m-rise">
      {!isTv && <RoundButton label={t("gtv.back")} onClick={back} className="sp-round self-center"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <span className="sp-eyebrow w-full">{t(kind === "movie" ? "nav.movies" : "nav.shows")}</span>
      <h2 dir="auto" className="sp-page-title min-w-0">{group}</h2>
      <span className="sp-count">{items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })}</span>
    </div>
    <div data-nav-group className="sp-toolbar">
      <label className="sp-search"><Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} unstyled className="h-full min-w-0 flex-1 bg-transparent text-base outline-none [html[data-mode=mobile]_&]:text-[16px]" />
      </label>
      {sorts.length > 1 && (
        <ActionsMenu items={sorts.map(([s, l]) => ({ label: l, checked: s === sort, run: () => setSort(s) }))} trigger={(o) => (
          <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="sp-pick"><span className="text-muted-foreground">{t("gtv.filters.sort")}</span>{sortLabel}<ChevronsUpDown aria-hidden className="size-4 opacity-60" /></button>
        )} />
      )}
    </div>
    <SourceFilter />
  </>)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group}>
      {status !== "ready" || pending ? <Pending shape="posters" /> : !ok ? null : (
        <VGrid items={items} resetKey={sort} className="under-top" render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<>{head}{!items.length && <div className="h-[50vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}</>} />
      )}
    </Shell>
  )
}
