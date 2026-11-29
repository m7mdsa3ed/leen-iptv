import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Star, StarOff, Tv } from "lucide-react"
import { ALL, CONT, FAV, GroupList, useContinue } from "@/components/tv/groups"
import { Empty, Logo, Pending, Shell, groupLabel } from "@/components/tv/ui"
import { Pill, RoundButton } from "@/components/gtv"
import { SourceBadge, SourceFilter } from "../../common/source-ui"
import { useLive } from "@/layouts/hooks/use-live"
import { useProgramme } from "@/player/programme"
import { useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/types"
import { Head, Hints, reelKeys, useSwipe } from "../ui"

/** The tuned channel, waited on for a moment so a run of zaps does not fetch a guide per channel passed. */
function useSettled<T>(v: T, ms: number) {
  const [s, setS] = useState(v)
  useEffect(() => { const id = window.setTimeout(() => setS(v), ms); return () => clearTimeout(id) }, [v, ms])
  return s
}

/** On now (title, times, progress, plot) and Up next of the settled channel. */
function Guide({ item }: { item: Item }) {
  const t = useT()
  const { ready, current, next, pct } = useProgramme(item)
  const span = (a: number, b: number) => `${fmt.time(a)} - ${fmt.time(b)}`
  if (!ready) return <div aria-hidden className="mt-5 space-y-3"><div className="skel h-3 w-20" /><div className="skel h-7 w-3/4" /><div className="skel h-3 w-1/3" /></div>
  if (!current) return <p className="rl-plot">{t("rl.live.noGuide")}</p>
  return (
    <div className="rl-guide m-fade">
      <div className="rl-label">{t("rl.live.onNow")}</div>
      <div dir="auto" className="rl-prog">{current.title}</div>
      <div className="rl-guide-time">
        <bdi dir="ltr">{span(current.start, current.end)}</bdi>
        <span dir="ltr" aria-hidden className="rl-track flex-1"><span style={{ width: `${pct}%` }} /></span>
      </div>
      {current.plot && <p dir="auto" className="rl-plot">{current.plot}</p>}
      {next && <div className="rl-next"><span className="rl-label">{t("rl.live.next")}</span><bdi dir="ltr" className="opacity-70">{fmt.time(next.start)}</bdi><span dir="auto" className="min-w-0 truncate">{next.title}</span></div>}
    </div>
  )
}

/** The channels around the tuned one, like a tuning dial: two above, three below; a tap tunes it. Not focusable (the stage owns Up/Down). */
function Dial({ items, i, pick }: { items: Item[]; i: number; pick: (n: number) => void }) {
  const t = useT()
  const from = Math.max(0, i - 2), list = items.slice(from, i + 4)
  return (
    <ol aria-label={t("rl.live.dial")} className="rl-dial">
      {list.map((c, n) => {
        const k = from + n, on = k === i
        return (
          <li key={c.id}>
            <button type="button" tabIndex={-1} aria-current={on ? "true" : undefined} onClick={() => pick(k)} className={cn("rl-dial-row", on && "rl-dial-on")} style={{ opacity: on ? 1 : 1 - Math.min(3, Math.abs(k - i)) * 0.22 }}>
              <span dir="ltr" className="rl-dial-n">{c.num != null ? fmt.digits(c.num) : fmt.digits(k + 1)}</span>
              <Logo item={c} className="rl-dial-logo" />
              <span dir="auto" className="min-w-0 flex-1 truncate">{c.name}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Reel Live = one channel at a time, full screen. Up/Down (and Channel +/-) zap through the category, Left/Right change the category; OK
 * (Watch) plays it with the category as the zapping queue, Yellow toggles favourite. The guide of the channel you stop on loads after a
 * short settle. Phones: swipe up / down to zap, sideways for the next category. The category chips stay above (Up from the first channel).
 */
export default function Live() {
  const { groups, status, g, setG, items, isFav, toggleFav, open } = useLive()
  const t = useT()
  const mode = useMode()
  const cont = useContinue("live")
  const order = useMemo(() => [...(cont.length ? [CONT] : []), FAV, ALL, ...groups], [cont.length, groups])
  const [id, setId] = useState<string>()
  const [dir, setDir] = useState<"up" | "down" | "next" | "prev">()
  let i = id ? items.findIndex((x) => x.id === id) : -1
  if (i < 0) i = 0
  const item = items[i] as Item | undefined
  const shown = useSettled(item, mode === "tv" ? 400 : 160)
  const title = (d: 1 | -1) => { const n = i + d; if (n < 0 || n >= items.length) return false; setId(items[n].id); setDir(d > 0 ? "down" : "up"); return true }
  const gi = Math.max(0, order.indexOf(g))
  const step = (d: 1 | -1) => { const n = gi + d; if (n < 0 || n >= order.length) return false; setG(order[n]); setId(undefined); setDir(d > 0 ? "next" : "prev"); return true }
  const swipe = useSwipe({ title, step })
  const onKey = reelKeys({ title, step, vertical: true, fav: () => item && toggleFav(item) })
  const fav = !!item && isFav(item)

  return (
    <Shell page="live" title={t("nav.live")}>
      {status !== "ready" ? <Pending shape="grid" /> : (
        <section aria-roledescription={t("rl.live.role")} aria-label={t("nav.live")} onKeyDown={onKey} {...(mode === "mobile" ? swipe : {})} className="rl-stage rl-live under-top under-bleed under-bottom -ms-[var(--gs)] -me-[var(--gx)]">
          <div aria-hidden className="rl-art rl-art-live"><span className="rl-art-scrim" /></div>
          <div className="rl-top"><div className="rl-toolbar">
            <Head title={t("nav.live")} count={fmt.plural("rl.count.channels", items.length)} />
            <SourceFilter />
            <GroupList kind="live" groups={groups} active={g} onPick={(x) => { setG(x); setId(undefined) }} />
          </div></div>
          {!item ? <div className="rl-body"><Empty>{t("gtv.live.empty")}</Empty></div> : (<>
            <div key={item.id} aria-hidden className="rl-art-logo m-fade"><Logo item={item} className="size-full object-contain" /></div>
            <div className="rl-body">
              <div aria-live="polite" className="rl-copy-wrap">
                <div key={item.id} className={cn("rl-copy", dir && `rl-in-${dir}`)}>
                  <div className="rl-eyebrow">
                    {mode !== "tv" && <button type="button" tabIndex={-1} aria-label={t("rl.live.prevCat")} disabled={gi === 0} onClick={() => step(-1)} className="rl-cat-arrow"><ChevronLeft className="rtl-flip" /></button>}
                    <span dir="auto" className="truncate">{groupLabel(g, t)}</span>
                    {mode !== "tv" && <button type="button" tabIndex={-1} aria-label={t("rl.live.nextCat")} disabled={gi >= order.length - 1} onClick={() => step(1)} className="rl-cat-arrow"><ChevronRight className="rtl-flip" /></button>}
                    <span className="rl-count" dir="ltr"><b>{fmt.digits(String(i + 1).padStart(2, "0"))}</b>/{fmt.digits(String(items.length).padStart(2, "0"))}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rl-onair"><span aria-hidden className="rl-onair-dot" />{item.num != null ? t("rl.live.channel", { n: fmt.digits(item.num) }) : t("rl.live.live")}</span>
                    <SourceBadge item={item} />
                  </div>
                  <div className="rl-logo"><Logo item={item} className="size-full object-contain p-[12%]" /></div>
                  <h2 dir="auto" className="rl-title">{item.name}</h2>
                </div>
                {shown && shown.id === item.id ? <Guide item={shown} /> : <div aria-hidden className="mt-5 space-y-3"><div className="skel h-3 w-20" /><div className="skel h-7 w-3/4" /></div>}
              </div>
              <div data-nav-group className="rl-actions">
                <Pill variant="primary" data-autofocus="" onClick={() => open(item)} className="rl-play"><Tv />{t("gtv.home.watchLive")}</Pill>
                <RoundButton label={t(fav ? "rl.live.unfav" : "rl.live.fav")} title={t(fav ? "rl.live.unfav" : "rl.live.fav")} aria-pressed={fav} active={fav} onClick={() => toggleFav(item)} className="rl-round">
                  {fav ? <StarOff /> : <Star />}
                </RoundButton>
              </div>
              <Hints live />
            </div>
            {mode !== "mobile" && <Dial items={items} i={i} pick={(n) => { setId(items[n].id); setDir(n > i ? "down" : "up") }} />}
          </>)}
        </section>
      )}
    </Shell>
  )
}
