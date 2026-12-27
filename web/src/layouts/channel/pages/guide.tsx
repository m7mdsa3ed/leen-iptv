import { memo, useEffect } from "react"
import { Info } from "lucide-react"
import { GroupList, liveRowMenu } from "@/components/tv/groups"
import { Empty, Logo, Pending, Shell, VList } from "@/components/tv/ui"
import { SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useProgramme, type Programme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/types"
import { Led, span, useKnown, useNow, useSettled, type Known } from "../parts"

const HALF = 30 * 60_000

/** Where a programme sits on the time track (0..1 of the window), or null when it is outside it. */
const place = (p: Programme, t0: number, len: number) => {
  const a = (p.start - t0) / len, b = (p.end - t0) / len
  if (b <= 0 || a >= 1) return null
  return { left: Math.max(0, a), width: Math.min(1, b) - Math.max(0, a), cut: a < 0 }
}

/** One channel line: the channel cell, then its track. Only the focused (settled) row asks for a guide; what it learnt is kept by the page. */
const GuideRow = memo(function GuideRow({ item: i, on, cur, known, t0, len, now, mode, onPick, onOpen, onFav, onData }: {
  item: Item; on: boolean; cur: boolean; known?: Known; t0: number; len: number; now: number; mode: string
  onPick: (i: Item) => void; onOpen: (i: Item) => void; onFav: (i: Item) => void; onData: (id: string, k: Known) => void
}) {
  const t = useT()
  const p = useProgramme(i, on)
  useEffect(() => { if (on && p.ready) onData(i.id, { current: p.current, next: p.next }) }, [on, p.ready, p.current, p.next, i.id, onData])
  const k = on && p.ready ? { current: p.current, next: p.next } : known
  const blocks = k ? ([k.current, k.next].filter(Boolean) as Programme[]) : []
  const nowAt = (now - t0) / len
  return (
    <button type="button" data-nav aria-current={cur ? "true" : undefined} onFocus={() => onPick(i)} onMouseEnter={() => mode !== "tv" && onPick(i)} onClick={() => onOpen(i)} {...liveRowMenu(i, mode, onFav)}
      aria-label={[i.name, k?.current?.title].filter(Boolean).join(", ")} className="ch-grow">
      <span className="ch-gcell">
        <Led n={i.num} className="ch-led-sm" />
        <Logo item={i} className="ch-gcell-logo" />
        <span dir="auto" className="ch-gcell-name">{i.name}</span>
      </span>
      <span className="ch-track">
        {blocks.map((b) => {
          const at = place(b, t0, len)
          if (!at) return null
          const live = b.start <= now && b.end > now
          return (
            <span key={b.start} data-live={live ? "" : undefined} className={cn("ch-blk", at.cut && "ch-blk-cut")} style={{ left: `${at.left * 100}%`, width: `${at.width * 100}%` }}>
              <span dir="auto" className="ch-blk-title">{b.title}</span>
              <span className="ch-blk-time">{at.cut ? t("ch.guide.started", { time: fmt.time(b.start) }) : fmt.time(b.start)}</span>
            </span>
          )
        })}
        {!blocks.length && <span className={cn("ch-blk ch-blk-empty", on && !p.ready && "skel")} style={{ left: 0, width: "100%" }}>{k ? t("ch.guide.none") : ""}</span>}
        {nowAt > 0 && nowAt < 1 && <span aria-hidden className="ch-nowline" style={{ left: `${nowAt * 100}%` }} />}
      </span>
    </button>
  )
})

/** The focused channel over the grid: number, logo, name, then what is on now (times, progress, plot) and next, from what its row learnt. */
function Banner({ item, k, loading, now }: { item: Item; k?: Known; loading: boolean; now: number }) {
  const t = useT()
  const c = k?.current
  const pct = c ? Math.max(0, Math.min(1, (now - c.start) / (c.end - c.start))) : 0
  return (
    <section aria-live="polite" className="ch-banner m-fade" key={item.id}>
      <Logo item={item} className="ch-banner-logo" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-3"><Led n={item.num} /><span dir="auto" className="ch-info-title truncate">{item.name}</span></div>
        {c ? (
          <div className="mt-1 min-w-0">
            <div dir="auto" className="ch-prog truncate"><span className="ch-label me-2">{t("ch.guide.now")}</span>{c.title}</div>
            <div className="ch-times"><bdi dir="ltr">{span(c)}</bdi><span dir="ltr" aria-hidden className="ch-bar-track"><span style={{ transform: `scaleX(${pct})` }} /></span></div>
            {c.plot && <p dir="auto" className="ch-plot line-clamp-1">{c.plot}</p>}
          </div>
        ) : <p className="ch-muted mt-1">{loading ? t("ch.guide.loading") : k ? t("ch.live.noGuide") : t("ch.guide.focusToLoad")}</p>}
      </div>
      {k?.next && <div className="ch-banner-next"><div className="ch-label">{t("ch.live.next")}</div><div dir="auto" className="truncate"><bdi dir="ltr" className="me-2 tabular-nums">{fmt.time(k.next.start)}</bdi>{k.next.title}</div></div>}
    </section>
  )
}

/**
 * Channel Guide: a time grid (dir=ltr): channels down, half-hour columns across, a now line. Sources only send now / next
 * (`useProgramme`: Xtream short EPG, Jellyfin guide), so each row shows those two blocks, fetched for the focused row once it settles
 * and kept while the page lives. The banner on top describes the focused channel; OK plays it with the category as the zapping queue.
 */
export default function Guide() {
  const t = useT()
  const mode = useMode()
  const { status, groups, g, setG, items, sel, setSel, open, toggleFav } = useLive()
  const known = useKnown()
  const now = useNow()
  const focus = useSettled(sel, mode === "tv" ? 450 : 200)
  const slots = mode === "mobile" ? 3 : mode === "tv" ? 5 : 6
  const t0 = Math.floor(now / HALF) * HALF, len = slots * HALF
  const shown = sel ?? items[0] ?? null
  const rowH = mode === "tv" ? 68 : mode === "mobile" ? 60 : 54
  const nowAt = (now - t0) / len
  return (
    <Shell page="live" title={t("ch.tab.guide")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        <div className="ch-guide">
          {shown && <Banner item={shown} k={known.get(shown.id)} loading={focus?.id === shown.id && !known.get(shown.id)} now={now} />}
          <div className="flex flex-col gap-2">
            <SourceFilter />
            <GroupList kind="live" groups={groups} active={g} onPick={setG} />
          </div>
          <div dir="ltr" aria-hidden className="ch-timehead">
            <span className="ch-gcell ch-gcell-head"><Info className="size-4" /><span className="truncate">{fmt.date(now, { weekday: "short", day: "numeric", month: "short" })}</span></span>
            <span className="ch-track">
              {Array.from({ length: slots }, (_, n) => <span key={n} className="ch-slot" style={{ left: `${(n / slots) * 100}%` }}>{fmt.time(t0 + n * HALF)}</span>)}
              {nowAt > 0 && nowAt < 1 && <span className="ch-nowline ch-nowline-head" style={{ left: `${nowAt * 100}%` }} />}
            </span>
          </div>
          {/* the time grid is always left to right (RTL too): time runs one way on every guide */}
          <div dir="ltr" className="ch-gridwrap">
            <VList items={items} rowH={rowH} className="ch-list -mx-5 min-h-0 flex-1" head={!items.length ? <div className="h-[30vh]"><Empty>{t("gtv.live.empty")}</Empty></div> : undefined}
              render={(i) => <GuideRow item={i} on={focus?.id === i.id} cur={shown?.id === i.id} known={known.get(i.id)} t0={t0} len={len} now={now} mode={mode} onPick={setSel} onOpen={open} onFav={toggleFav} onData={known.put} />} />
          </div>
          <p className="ch-muted ch-note">{t("ch.guide.note")}</p>
        </div>
      )}
    </Shell>
  )
}
