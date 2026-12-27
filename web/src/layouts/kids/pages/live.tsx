import { useMemo } from "react"
import { Tv } from "lucide-react"
import { ALL, FAV } from "@/components/tv/groups"
import { Pending, Shell, VGrid } from "@/components/tv/ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { Chips, Head, Note, Tile, useKidFilter } from "../parts"
import { kidsFirst } from "../safe"

/** Kids TV: big channel logo tiles only (no guide, no list). The play queue is the shown tiles, so zapping in the player never reaches a hidden channel. */
export default function Live() {
  const t = useT()
  const L = useLive()
  const kid = useKidFilter()
  const mode = useMode()
  const items = useMemo(() => L.items.filter(kid.show), [L.items, kid])
  const chips = useMemo(() => [
    { key: ALL, label: t("kd.browse.all") },
    { key: FAV, label: t("kd.home.favs") },
    ...kidsFirst(L.groups.filter((g) => kid.group("live", g))).map((g) => ({ key: g, label: g })),
  ], [L.groups, kid, t])
  const open = (i: Item) => L.open(i, items)
  const minW = mode === "tv" ? 300 : mode === "mobile" ? 150 : 230
  return (
    <Shell page="live" title={t("kd.tab.live")}>
      {L.status !== "ready" ? <Pending shape="grid" /> : (
        <VGrid items={items} minW={minW} ratio={9 / 16} label={52} resetKey={L.g} className="under-top"
          render={(i: Item) => <Tile key={i.id} item={i} wide fluid onOpen={open} />}
          head={<>
            <Head title={t("kd.tab.live")} line={t("kd.live.line")} tone="coral" />
            <Chips items={chips} active={L.g} label={t("kd.browse.kinds")} onPick={L.setG} />
            {!items.length && <Note icon={<Tv />} title={t("kd.live.emptyTitle")} text={L.g === FAV ? t("kd.browse.emptyFavs") : t("kd.browse.emptyText")} />}
          </>} />
      )}
    </Shell>
  )
}
