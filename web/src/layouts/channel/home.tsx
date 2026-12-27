import { useMemo } from "react"
import { GroupList, useContinue } from "@/components/tv/groups"
import { Empty, Pending, Shell, VList } from "@/components/tv/ui"
import { SourceFilter } from "../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/types"
import { ChannelRow, Monitor, Strip, useSettled } from "./parts"

/**
 * Channel Home = live TV, like a cable box: the monitor (the tuned channel: logo screen, on air with progress, up next) stays on top;
 * under it one list: Recent channels and Favourite channels as quick strips, the category strip, then every channel of the category.
 * Focus tunes the monitor (settled, so one guide request per stop); OK plays with that list as the zapping queue. Phones: the monitor is a card in the list.
 */
export default function Home() {
  const t = useT()
  const mode = useMode()
  const mobile = mode === "mobile"
  const { status, channels, groups, g, setG, items, sel, setSel, isFav, toggleFav, open } = useLive()
  const recent = useContinue("live")
  const favs = useMemo(() => channels.filter(isFav), [channels, isFav])
  const shown = useSettled(sel ?? recent[0] ?? items[0] ?? null, mode === "tv" ? 350 : 120)
  const rowH = mode === "tv" ? 64 : mode === "mobile" ? 60 : 52
  const openFrom = (i: Item, from: Item[]) => open(i, from)
  return (
    <Shell page="home" title={t("ch.tab.live")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        <div className="ch-home">
          {!mobile && (shown ? <Monitor item={shown} onOpen={open} /> : <div className="ch-deck ch-deck-empty"><p className="ch-muted">{t("ch.live.pick")}</p></div>)}
          <VList items={items} rowH={rowH} className={cn("ch-list -mx-5 min-h-0 flex-1", mobile && "under-top")} head={(
            <div className="flex flex-col gap-3 px-5 pb-3 pt-2">
              {mobile && shown && <Monitor item={shown} onOpen={open} compact />}
              {recent.length > 0 && <Strip title={t("ch.live.recent")} items={recent.slice(0, 24)} mode={mode} onPick={setSel} onOpen={openFrom} onFav={toggleFav} />}
              {favs.length > 0 && <Strip title={t("ch.live.favs")} items={favs.slice(0, 40)} mode={mode} onPick={setSel} onOpen={openFrom} onFav={toggleFav} />}
              <div className="ch-head"><h2 className="ch-title">{t("ch.live.channels")}</h2><span className="ch-count">{fmt.plural("ch.count.channels", items.length)}</span></div>
              <SourceFilter />
              <GroupList kind="live" groups={groups} active={g} onPick={setG} />
              {!items.length && <div className="h-[30vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
            </div>
          )} render={(i) => <ChannelRow item={i} fav={isFav(i)} on={shown?.id === i.id} onPick={setSel} onOpen={open} onFav={toggleFav} mode={mode} />} />
        </div>
      )}
    </Shell>
  )
}
