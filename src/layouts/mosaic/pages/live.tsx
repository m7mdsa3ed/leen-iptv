import { useState } from "react"
import { GroupList } from "@/components/tv/groups"
import { Empty, Pending, Shell, VGrid } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useCatalog } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { ChannelTile, Head, Pane, Split, useCaption, useTile } from "../ui"

/** Mosaic Live: a wall of channel logos (square tiles); the pane tunes the focused channel: on now with its progress, up next, Watch. OK plays with the shown channels as the zapping queue. */
export default function Live() {
  const { groups, status, g, setG, items, isFav, toggleFav, open } = useLive()
  const mode = useMode()
  const t = useT()
  const byId = useCatalog((s) => s.byId)
  const [pin, setPin] = useState<string>()
  const minW = Math.round(useTile() * 1.05)
  const caption = useCaption()
  const item = (pin ? byId.get(pin) : undefined) ?? items[0]
  return (
    <Shell page="live" title={t("nav.live")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        <Split onPin={setPin} pane={<Pane item={item} queue={items} />}>
          {/* one tree whether or not the category has channels: a different root would remount the focused group chip (an empty Favorites) */}
          <VGrid items={items} className="under-top mo-grid" minW={minW} ratio={1} label={caption} resetKey={g}
            render={(i: Item) => <ChannelTile key={i.id} item={i} fav={isFav(i)} onOpen={open} onFav={toggleFav} mode={mode} />}
            head={<>
              <Head kicker={t("mo.kicker.tv")} title={t("nav.live")} count={fmt.plural("mo.count.channels", items.length)} />
              <SourceFilter />
              <GroupList kind="live" groups={groups} active={g} onPick={setG} />
              <div className="h-3" />
              {!items.length && <div className="h-[40vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
            </>} />
        </Split>
      )}
    </Shell>
  )
}
