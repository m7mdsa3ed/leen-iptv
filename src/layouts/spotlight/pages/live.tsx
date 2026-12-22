import { memo, useEffect, useState } from "react"
import { Play, Star } from "lucide-react"
import { ALL, CONT, FAV, liveRowMenu, useGroupCount } from "@/components/tv/groups"
import { Empty, Logo, Shell, VList, Pending, groupLabel } from "@/components/tv/ui"
import { openItemMenu } from "@/components/tv/card-menu"
import { Pill } from "@/components/gtv"
import { SourceBadge, SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useProgramme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { Cats, useSideCats } from "../cats"
import { cn } from "@/lib/utils"

/** The picked channel, waited on for a moment so a run of D-pad presses does not fetch a guide per channel passed. */
function useSettled<T>(v: T, ms: number) {
  const [s, setS] = useState(v)
  useEffect(() => { const id = window.setTimeout(() => setS(v), ms); return () => clearTimeout(id) }, [v, ms])
  return s
}

/** One channel line: number, logo, name, source, favourite. Focus / hover tunes the preview; OK plays it with the list as the zapping queue. */
const ChannelRow = memo(function ChannelRow({ item: i, fav, on, onPick, onOpen, onFav, mode }: { item: Item; fav: boolean; on: boolean; onPick: (i: Item) => void; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string }) {
  return (
    <button type="button" data-nav data-pill aria-current={on ? "true" : undefined} onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} data-hold="" onContextMenu={(e) => { e.preventDefault(); openItemMenu(i, e.currentTarget, onOpen) }} className="sp-ch">
      <span dir="ltr" className="sp-ch-n">{i.num != null ? fmt.digits(i.num) : ""}</span>
      <Logo item={i} className="sp-ch-logo" />
      <span dir="auto" className="min-w-0 flex-1 truncate">{i.name}</span>
      <SourceBadge item={i} dot />
      {fav && <Star aria-hidden className="size-4 shrink-0 fill-current text-accent-blue" />}
    </button>
  )
})

/** The tuned channel: its logo on a glowing card, On now (title, times, progress, plot), Up next, and Watch. Only Watch is focusable. */
function Tuner({ item, onOpen }: { item: Item; onOpen: (i: Item) => void }) {
  const t = useT()
  const tv = useMode() === "tv"
  const { ready, current, next, pct } = useProgramme(item)
  const span = (a: number, b: number) => `${fmt.time(a)} - ${fmt.time(b)}`
  return (
    <div key={item.id} className="m-fade flex min-h-0 flex-1 flex-col">
      <div className="sp-tuner-art"><Logo item={item} className="size-full object-contain p-[14%]" /></div>
      <div className="mt-5 flex items-center gap-3">
        <span className="sp-eyebrow">{item.num != null ? t("sp.live.channel", { n: fmt.digits(item.num) }) : t("nav.live")}</span>
        <SourceBadge item={item} />
      </div>
      <h2 dir="auto" className="sp-tuner-title">{item.name}</h2>
      <div className="mt-4 min-h-0">
        {!ready ? (
          <div aria-hidden className="space-y-3"><div className="skel h-3 w-20" /><div className="skel h-6 w-3/4" /><div className="skel h-3 w-1/3" /></div>
        ) : current ? (
          <>
            <div className="sp-label">{t("sp.live.onNow")}</div>
            <div dir="auto" className="sp-prog">{current.title}</div>
            <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground">
              <bdi dir="ltr">{span(current.start, current.end)}</bdi>
              <span dir="ltr" aria-hidden className="sp-track flex-1"><span style={{ width: `${pct}%` }} /></span>
            </div>
            {current.plot && <p dir="auto" className="mt-3 line-clamp-3 text-base leading-relaxed text-foreground/80">{current.plot}</p>}
            {next && (
              <div className="mt-5">
                <div className="sp-label">{t("sp.live.next")}</div>
                <div dir="auto" className="truncate text-lg"><bdi dir="ltr" className="me-3 text-muted-foreground">{fmt.time(next.start)}</bdi>{next.title}</div>
              </div>
            )}
          </>
        ) : <p className="text-base text-muted-foreground">{t("sp.live.noGuide")}</p>}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
        {!tv && <Pill variant="primary" onClick={() => onOpen(item)} className="sp-play"><Play className="fill-current" />{t("gtv.home.watchLive")}</Pill>}
        <p className="text-sm text-muted-foreground">{tv ? t("pages.live.selectTv") : t("sp.live.hint")}</p>
      </div>
    </div>
  )
}

/** Spotlight Live = channel surfing: categories in a column beside (or a strip over) a list of channels; the channel under focus is tuned in the pane beside it (desktop, tablet, TV). Phones: the list only. */
export default function Live() {
  const { groups, status, g, setG, items, sel, setSel, isFav, toggleFav, open } = useLive()
  const mode = useMode()
  const t = useT()
  const shown = useSettled(sel ?? items[0] ?? null, mode === "tv" ? 350 : 120)
  const pane = mode !== "mobile"
  const side = useSideCats()
  const count = useGroupCount("live")
  const cats = <Cats kind="live" title={t("nav.live")} items={status === "ready" ? [...(count(CONT) || g === CONT ? [CONT] : []), FAV, ALL, ...groups] : []} active={g} onPick={setG} side={side} />
  const rowH = mode === "tv" ? 72 : mode === "mobile" ? 60 : 56
  return (
    <Shell page="live" title={t("nav.live")}>
      <div className={cn("flex h-full", side ? "sp-split" : "gap-[var(--gx)]")}>
        {side && cats}
        {status !== "ready" ? <div className="min-w-0 flex-1"><Pending shape="grid" /></div> : <>
          {/* one tree whether or not the category has channels: a different root would remount the focused group chip (an empty Favorites) */}
          <VList items={items} rowH={rowH} className="under-top min-w-0 flex-1 -mx-5" glide head={(
            <div className="flex flex-col gap-2 px-5 pb-3">
              <div className={side ? "sp-list-head" : "sp-page-head"}>{side ? <h3 dir="auto" className="sp-list-title">{groupLabel(g, t)}</h3> : <h2 className="sp-page-title">{t("nav.live")}</h2>}<span className="sp-count">{fmt.plural("sp.count.channels", items.length)}</span></div>
              <SourceFilter />
              {!side && cats}
              {!items.length && <div className="h-[40vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
            </div>
          )} render={(i) => <ChannelRow item={i} fav={isFav(i)} on={shown?.id === i.id} onPick={setSel} onOpen={open} onFav={toggleFav} mode={mode} />} />
          {pane && <aside className="sp-tuner">{shown ? <Tuner item={shown} onOpen={open} /> : <p className="text-muted-foreground">{t("pages.live.select")}</p>}</aside>}
        </>}
      </div>
    </Shell>
  )
}
