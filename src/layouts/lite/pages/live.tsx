import { memo } from "react"
import { Star } from "lucide-react"
import { GroupList, liveRowMenu } from "@/components/tv/groups"
import { Empty, Logo, Shell, VList } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useProgramme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { Head, Loading, useRowH, useSettled } from "../ui"

/** Now / next of the ONE settled channel, as one line of text inside its row (the only row that asks the guide). */
function NowNext({ item }: { item: Item }) {
  const t = useT()
  const { ready, current, next } = useProgramme(item)
  if (!ready) return <span className="lt-sub">{t("lt.live.guide")}</span>
  if (!current) return <span className="lt-sub">{t("lt.live.noGuide")}</span>
  return (
    <span dir="auto" className="lt-sub">
      <b className="lt-now">{t("lt.live.now")}</b> {current.title}
      {next && <> <span aria-hidden>{"\u00b7"}</span> <span className="opacity-80">{t("lt.live.next")}</span> <bdi dir="ltr">{fmt.time(next.start)}</bdi> {next.title}</>}
    </span>
  )
}

/** A channel row: number, logo, name, then now/next when it is the tuned row (else its category). OK plays it with the list as the zapping queue. */
const ChannelRow = memo(function ChannelRow({ item: i, fav, on, onPick, onOpen, onFav, mode }: { item: Item; fav: boolean; on: boolean; onPick: (i: Item) => void; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string }) {
  return (
    <button type="button" data-nav data-pill aria-current={on ? "true" : undefined} onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} className="lt-row">
      <span dir="ltr" className="lt-num">{i.num != null ? fmt.digits(i.num) : ""}</span>
      <Logo w={96} item={i} className="lt-logo" />
      <span className="lt-row-main">
        <span dir="auto" className="lt-row-title">{i.name}</span>
        {on ? <NowNext item={i} /> : <span dir="auto" className="lt-sub">{i.group}</span>}
      </span>
      {fav && <Star aria-hidden className="lt-flag lt-fav" />}
    </button>
  )
})

/** Lite Live: head, source filter, category strip, then one virtualised channel list. Now/next is fetched for the settled focused row only. */
export default function Live() {
  const { groups, status, g, setG, items, sel, setSel, isFav, toggleFav, open } = useLive()
  const mode = useMode()
  const t = useT()
  const rowH = useRowH()
  const tuned = useSettled(sel, mode === "tv" ? 450 : 200)
  return (
    <Shell page="live" title={t("lt.tab.live")}>
      {status !== "ready" ? <Loading /> : (
        <VList items={items} rowH={rowH} className="under-top lt-vlist" head={(
          <div className="lt-vhead">
            <Head title={t("lt.tab.live")} count={fmt.plural("lt.count.channels", items.length)} />
            <SourceFilter />
            <GroupList kind="live" groups={groups} active={g} onPick={setG} />
            <p className="lt-hint">{mode === "tv" ? t("pages.live.selectTv") : t("lt.live.hint")}</p>
            {!items.length && <div className="h-[40vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
          </div>
        )} render={(i) => <ChannelRow item={i} fav={isFav(i)} on={tuned?.id === i.id} onPick={setSel} onOpen={open} onFav={toggleFav} mode={mode} />} />
      )}
    </Shell>
  )
}
