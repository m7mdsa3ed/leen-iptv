import { memo } from "react"
import { Star } from "lucide-react"
import { GroupList, liveRowMenu } from "@/components/tv/groups"
import { Empty, Logo, Shell, VGrid, Pending, useK } from "@/components/tv/ui"
import { SourceBadge, SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { useBadges } from "@/lib/sources"
import type { Item } from "@/lib/types"
import { PageHead } from "../parts"

/** One channel as a horizontal strip: a big condensed number, the logo on a square plate, the name; favourite star + source badge at the end.
 *  Memoised: pass stable onOpen / onFav (the page's hook functions). */
const ChannelStrip = memo(function ChannelStrip({ item: i, fav, onOpen, onFav, mode, k, badge }: { item: Item; fav: boolean; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string; k: number; badge: boolean }) {
  return (
    <button data-nav data-card data-id={i.id} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} className="cl-chan" style={{ height: 76 * k }}>
      <span data-tilewrap className="cl-chan-plate">
        <span data-tile className="cl-chan-logo"><Logo item={i} className="size-full p-2" /></span>
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </span>
      <span dir="ltr" className="cl-chan-n">{i.num != null ? fmt.digits(i.num) : ""}</span>
      <span dir="auto" className="cl-chan-name">{i.name}</span>
      <SourceBadge item={i} on={badge} dot />
      {fav && <Star aria-hidden className="size-4 shrink-0 fill-current text-accent-blue" />}
    </button>
  )
})

/** Classic Live: a display head with the channel count, the source filter and category tabs, then a grid of channel strips (number, logo, name). */
export default function Live() {
  const { groups, status, g, setG, items, isFav, toggleFav, open } = useLive()
  const mode = useMode()
  const t = useT()
  const k = useK()
  const badge = useBadges()
  const minW = mode === "tv" ? 380 : mode === "mobile" ? 260 : 300
  return (
    <Shell page="live" title={t("gtv.live.title")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        // one tree whether or not the category has channels: a different root would remount the focused group chip
        <VGrid items={items} className="under-top" minW={minW} ratio={0} label={76 + 4} render={(i) => <ChannelStrip key={i.id} item={i} fav={isFav(i)} onOpen={open} onFav={toggleFav} mode={mode} k={k} badge={badge} />}
          head={<div className="cl-browse">
            {mode !== "mobile" && <PageHead eyebrow={t("gtv.live.eyebrow")} title={t("gtv.live.title")} sub={fmt.plural("gtv.live.count", items.length)} />}
            <SourceFilter />
            <GroupList kind="live" groups={groups} active={g} onPick={setG} />
            {!items.length && <div className="h-[50vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
          </div>} />
      )}
    </Shell>
  )
}
