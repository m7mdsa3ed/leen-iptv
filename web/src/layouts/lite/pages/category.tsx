import { ChevronsUpDown, Search } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { Empty, Shell, VList, useCardFlags } from "@/components/tv/ui"
import { TextInput } from "@/components/tv/text-input"
import { SourceFilter } from "../../common/source-ui"
import { useKindPending } from "@/lib/catalog"
import { useCategory } from "@/layouts/hooks/use-category"
import { fmt, useT } from "@/lib/i18n"
import { Head, Loading, TitleRow, useRowH, useTopOn } from "../ui"

/** Lite category page: head (kind, name, count), a toolbar (filter field + Sort), then the virtualised list of rows. Route id = `${kind}|${category}`. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const rowH = useRowH()
  const ref = useTopOn(sort)
  const sortLabel = sorts.find(([s]) => s === sort)?.[1] ?? sorts[0]?.[1] ?? ""
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group}>
      {status !== "ready" || pending ? <Loading /> : !ok ? null : (
        <div ref={ref} className="h-full">
          <VList items={items} rowH={rowH} className="under-top lt-vlist"
            render={(i) => <TitleRow item={i} onOpen={open} pct={pct(i)} fav={flags.fav(i)} locked={flags.locked(i)} />}
            head={(
              <div className="lt-vhead">
                <Head back={back} kicker={t(kind === "movie" ? "lt.tab.movies" : "lt.tab.shows")} title={group}
                  count={items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })} />
                <div data-nav-group className="lt-toolbar">
                  <label className="lt-field"><Search aria-hidden className="size-5 shrink-0 opacity-60" />
                    <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} unstyled className="h-full min-w-0 flex-1 bg-transparent text-base outline-none [html[data-mode=mobile]_&]:text-[16px]" />
                  </label>
                  {sorts.length > 1 && (
                    <ActionsMenu items={sorts.map(([s, l]) => ({ label: l, checked: s === sort, run: () => setSort(s) }))} trigger={(o) => (
                      <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="lt-btn"><span className="opacity-70">{t("gtv.filters.sort")}</span>{sortLabel}<ChevronsUpDown aria-hidden className="size-4 opacity-60" /></button>
                    )} />
                  )}
                </div>
                <SourceFilter />
                {!items.length && <div className="h-[40vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}
              </div>
            )} />
        </div>
      )}
    </Shell>
  )
}
