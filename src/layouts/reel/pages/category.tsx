import { useMemo } from "react"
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
import { useTitleActions } from "../../home-data"
import { Head, Stage, StageSkel, ViewToggle, useReel, useReelView, type ReelRow } from "../ui"

/** Reel category page (route id `${kind}|${category}`): the reel over the category (one row: Left/Right walk it), a toolbar over the stage
    (Back, title + count, filter field, Sort, Reel / Grid); Grid = the same toolbar over the poster grid. */
export default function CategoryPage({ id }: { id: string }) {
  const t = useT()
  const mode = useMode()
  const { kind, group, status, ok, all, items, sort, setSort, sorts, q, setQ, back, pct, open } = useCategory(id)
  const flags = useCardFlags()
  const pending = useKindPending(kind)
  const view = useReelView((s) => s.v)
  const acts = useTitleActions()
  const rows = useMemo<ReelRow[]>(() => [{ key: "cat", title: group, items }], [group, items])
  const reel = useReel(rows, `${sort}|${q}`)
  const sortLabel = sorts.find(([s]) => s === sort)?.[1] ?? sorts[0]?.[1] ?? ""
  const toolbar = (
    <div className="rl-toolbar">
      <Head eyebrow={t(kind === "movie" ? "nav.movies" : "nav.shows")} title={group}
        count={items.length === all.length ? fmt.plural("gtv.category.count", all.length) : fmt.plural("gtv.category.countOf", all.length, { shown: items.length })}>
        <ViewToggle />
      </Head>
      <div data-nav-group className="rl-tools">
        {!isTv && <RoundButton label={t("gtv.back")} onClick={back} className="rl-round"><ArrowLeft className="rtl-flip" /></RoundButton>}
        <label className="rl-search"><Search aria-hidden className="size-5 shrink-0 opacity-60" />
          <TextInput data-nav aria-label={t("gtv.category.filter")} dir="auto" type="search" autoComplete="off" placeholder={t("gtv.category.filter")} value={q} onChange={(e) => setQ(e.target.value)} unstyled className="h-full min-w-0 flex-1 bg-transparent text-base outline-none [html[data-mode=mobile]_&]:text-[16px]" />
        </label>
        {sorts.length > 1 && (
          <ActionsMenu items={sorts.map(([s, l]) => ({ label: l, checked: s === sort, run: () => setSort(s) }))} trigger={(o) => (
            <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={o.open} onClick={o.toggle} className="rl-pick"><span className="opacity-60">{t("gtv.filters.sort")}</span>{sortLabel}<ChevronsUpDown aria-hidden className="size-4 opacity-60" /></button>
          )} />
        )}
      </div>
      <SourceFilter />
    </div>
  )
  return (
    <Shell page={kind === "movie" ? "movies" : "series"} title={group} sub>
      {status !== "ready" || pending ? (view === "reel" ? <StageSkel /> : <Pending shape="posters" />) : !ok ? null
        : view === "grid" || !reel.item ? (
          <VGrid items={items} resetKey={sort} className="under-top rl-grid" minW={mode === "tv" ? 220 : undefined} render={(i) => <Card key={i.id} item={i} fluid pct={pct(i)} onOpen={open} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />}
            head={<>{toolbar}{!items.length && <div className="h-[44vh]"><Empty>{t("gtv.category.noMatch")}</Empty></div>}</>} />
        ) : <Stage reel={reel} acts={acts} label={group} top={toolbar} />}
    </Shell>
  )
}
