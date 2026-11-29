import { Card, Pill } from "@/components/gtv"
import { Empty, Pending, Shell, VGrid, useCardFlags } from "@/components/tv/ui"
import { useKindPending } from "@/lib/catalog"
import { TextInput } from "@/components/tv/text-input"
import { useCategory } from "@/layouts/hooks/use-category"
import { SourceFilter } from "../../common/source-ui"
import { fmt, useT } from "@/lib/i18n"
import { PageHead } from "../parts"

/** Every title of one category, as its own page: display head with Back, count, sort pills and a filter field. Route id = `${kind}|${category}`. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group}>
      {status !== "ready" || pending ? <Pending shape="posters" /> : !ok ? null : (
        // one tree whether or not anything matches: a different root would remount the filter input mid-typing
        <VGrid items={items} resetKey={sort} className="under-top" render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
          head={<div className="cl-browse">
            <PageHead back={back} eyebrow={t(kind === "movie" ? "nav.movies" : "nav.shows")} title={group}
              sub={items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })}
              end={<>
                {sorts.map(([s, label]) => <Pill key={s} variant={sort === s ? "primary" : "tonal"} aria-pressed={sort === s} onClick={() => setSort(s)}>{label}</Pill>)}
                <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" className="cl-field h-11 w-48 text-base focus-visible:ring-0 md:w-60 [html[data-mode=mobile]_&]:text-[16px]" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} />
              </>} />
            <SourceFilter />
            {!items.length && <div className="h-[50vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}
          </div>} />
      )}
    </Shell>
  )
}
