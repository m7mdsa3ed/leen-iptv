import { useMemo } from "react"
import { Clapperboard, Film } from "lucide-react"
import { ALL, CONT, FAV, useGroupCount } from "@/components/tv/groups"
import { Pending, Shell, VGrid } from "@/components/tv/ui"
import { useBrowse } from "@/layouts/hooks/use-browse"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import type { Item, Kind } from "@/lib/types"
import { Chips, Head, Note, Tile, useKidFilter } from "../parts"
import { kidsFirst } from "../safe"

/** Kids Movies / Cartoons & shows: a big head, one row of big category buttons (kid ones first, locked / adult ones never), then a grid of big poster tiles. */
export default function Browse({ kind }: { kind: Exclude<Kind, "live"> }) {
  const t = useT()
  const B = useBrowse(kind)
  const kid = useKidFilter()
  const mode = useMode()
  const count = useGroupCount(kind)
  const pending = useKindPending(kind)
  const movie = kind === "movie"
  const chips = useMemo(() => [
    { key: ALL, label: t("kd.browse.all") },
    ...(count(CONT) ? [{ key: CONT, label: t("kd.home.keepWatching") }] : []),
    { key: FAV, label: t("kd.home.favs") },
    ...kidsFirst(B.groups.filter((g) => kid.group(kind, g))).map((g) => ({ key: g, label: g })),
  ], [B.groups, kid, kind, count, t])
  const list = useMemo(() => B.list.filter(kid.show), [B.list, kid])
  const minW = mode === "tv" ? 250 : mode === "mobile" ? 140 : 200
  const title = t(movie ? "kd.tab.movies" : "kd.tab.shows")
  return (
    <Shell page={B.page} title={title}>
      {B.status !== "ready" || pending ? <Pending shape="posters" minW={minW} /> : (
        <VGrid items={list} minW={minW} label={64} resetKey={B.listKey} busy={B.switching} className="under-top"
          render={(i: Item) => <Tile key={i.id} item={i} fluid pct={B.pct(i)} onOpen={B.open} />}
          head={<>
            <Head title={title} line={t(movie ? "kd.browse.moviesLine" : "kd.browse.showsLine")} tone={movie ? "sun" : "grass"} />
            <Chips items={chips} active={B.g} label={t("kd.browse.kinds")} onPick={(k) => void B.pick(k)} />
            {!list.length && !B.switching && <Note icon={movie ? <Film /> : <Clapperboard />} title={t("kd.browse.emptyTitle")} text={B.g === FAV ? t("kd.browse.emptyFavs") : t("kd.browse.emptyText")} />}
          </>} />
      )}
    </Shell>
  )
}
