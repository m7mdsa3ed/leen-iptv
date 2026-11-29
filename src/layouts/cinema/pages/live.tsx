import { memo, useEffect, useState } from "react"
import { Star } from "lucide-react"
import { GroupList, liveRowMenu } from "@/components/tv/groups"
import { Empty, Logo, Shell, VList, Pending } from "@/components/tv/ui"
import { SourceBadge, SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useProgramme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"

/** One guide line: channel number, logo, name, favourite. Focus / hover picks it for the preview pane; OK plays it with the list as the zapping queue. */
const GuideRow = memo(function GuideRow({ item: i, fav, on, onPick, onOpen, onFav, mode }: { item: Item; fav: boolean; on: boolean; onPick: (i: Item) => void; onOpen: (i: Item) => void; onFav: (i: Item) => void; mode: string }) {
  return (
    <button type="button" data-nav data-pill aria-current={on ? "true" : undefined} onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)} className="cn-row">
      <span dir="ltr" className="cn-row-n">{i.num ?? "--"}</span>
      <Logo item={i} className="cn-row-logo" />
      <span dir="auto" className="min-w-0 flex-1 truncate">{i.name}</span>
      <SourceBadge item={i} dot />
      {fav && <Star aria-hidden className="size-4 shrink-0 fill-current text-accent-blue" />}
    </button>
  )
})

/** The picked channel, waited on for a moment so a run of D-pad presses does not fetch a guide per channel passed. */
function useSettled<T>(v: T, ms: number) {
  const [s, setS] = useState(v)
  useEffect(() => { const id = window.setTimeout(() => setS(v), ms); return () => clearTimeout(id) }, [v, ms])
  return s
}

/** The preview pane: the channel large, then On now (title, times, progress, plot) and Up next from its source's guide. Nothing in it is focusable. */
function Preview({ item }: { item: Item }) {
  const t = useT()
  const tv = useMode() === "tv"
  const { ready, current, next, pct } = useProgramme(item)
  const span = (a: number, b: number) => `${fmt.time(a)} - ${fmt.time(b)}`
  return (
    <div key={item.id} className="m-fade flex min-h-0 flex-col">
      <div className="cn-preview-art"><Logo item={item} className="size-full p-[12%]" /></div>
      <div className="mt-5 flex items-center gap-3">
        <span className="cn-kicker">{t("cn.live.channel", { n: item.num ? fmt.digits(item.num) : "--" })}</span>
        <SourceBadge item={item} />
      </div>
      <h2 dir="auto" className="cn-preview-title">{item.name}</h2>
      <div className="cn-rule" />
      {!ready ? (
        <div aria-hidden className="space-y-3"><div className="skel h-3 w-20" /><div className="skel h-6 w-3/4" /><div className="skel h-3 w-1/3" /></div>
      ) : current ? (
        <>
          <div className="cn-label">{t("cn.live.onNow")}</div>
          <div dir="auto" className="cn-prog-title">{current.title}</div>
          <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground">
            <bdi dir="ltr">{span(current.start, current.end)}</bdi>
            <span dir="ltr" className="h-[3px] flex-1 overflow-hidden bg-[var(--fg-10)]"><span className="block h-full bg-accent-blue" style={{ width: `${pct}%` }} /></span>
          </div>
          {current.plot && <p dir="auto" className="mt-3 line-clamp-3 text-base leading-relaxed text-foreground/80">{current.plot}</p>}
          {next && (
            <div className="mt-5">
              <div className="cn-label">{t("cn.live.next")}</div>
              <div dir="auto" className="truncate text-lg"><bdi dir="ltr" className="me-3 text-muted-foreground">{fmt.time(next.start)}</bdi>{next.title}</div>
            </div>
          )}
        </>
      ) : <p className="text-base text-muted-foreground">{t("cn.live.noGuide")}</p>}
      <p className="mt-auto pt-6 text-sm text-muted-foreground">{tv ? t("pages.live.selectTv") : t("cn.live.hint")}</p>
    </div>
  )
}

/** Cinema Live = a programme guide: categories over a list of channels, the picked one previewed beside it (desktop, tablet, TV). Phones: the list only. */
export default function Live() {
  const { groups, status, g, setG, items, sel, setSel, isFav, toggleFav, open } = useLive()
  const mode = useMode()
  const t = useT()
  const shown = useSettled(sel ?? items[0] ?? null, mode === "tv" ? 350 : 120)
  const pane = mode !== "mobile"
  const rowH = mode === "tv" ? 72 : mode === "mobile" ? 60 : 56
  return (
    <Shell page="live" title={t("cn.tab.guide")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        <div className="flex h-full gap-[var(--gx)]">
          {/* one tree whether or not the category has channels: a different root would remount the focused group chip (an empty Favorites) */}
          <VList items={items} rowH={rowH} className="under-top min-w-0 flex-1 -mx-5" head={(
            <div className="flex flex-col gap-2 px-5 pb-3">
              <div className="cn-page-head"><span className="cn-kicker">{fmt.plural("cn.live.count", items.length)}</span><h2 className="cn-page-title">{t("cn.tab.guide")}</h2></div>
              <SourceFilter />
              <GroupList kind="live" groups={groups} active={g} onPick={setG} />
              {!items.length && <div className="h-[40vh]"><Empty>{t("gtv.live.empty")}</Empty></div>}
            </div>
          )} render={(i) => <GuideRow item={i} fav={isFav(i)} on={shown?.id === i.id} onPick={setSel} onOpen={open} onFav={toggleFav} mode={mode} />} />
          {pane && <aside className="cn-preview">{shown ? <Preview item={shown} /> : <p className="text-muted-foreground">{t("pages.live.select")}</p>}</aside>}
        </div>
      )}
    </Shell>
  )
}
