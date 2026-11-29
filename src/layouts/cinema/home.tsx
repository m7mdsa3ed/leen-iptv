import { startTransition, useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react"
import { ArrowRight, Bookmark, BookmarkCheck, Clapperboard, Film, Info, Play, Tv } from "lucide-react"
import { cn } from "@/lib/utils"
import { Shell, TvButton, Empty, useCardFlags } from "@/components/tv/ui"
import { Card, Pill, RoundButton, SkelRail, useStaged } from "@/components/gtv"
import type { Item } from "@/lib/types"
import { fmt, useT } from "@/lib/i18n"
import { isTv } from "@/lib/device"
import { usePData } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import { useRoute } from "@/lib/nav"
import { useHomeData, type HeroPick } from "../home-data"
import { useLeft } from "../common/parts"
import { facts, useLayers } from "../common/stage"

const FIRST_RAILS = isTv ? 2 : 4 // rails painted on the first frame; the rest follow in a transition
const ROTATE = 9000 // ms per pick while nothing in the premiere has focus or the pointer (same length as .cn-stub-tick)
const num = (n: number) => fmt.digits(String(n).padStart(2, "0"))

/** A rail with a reel number and a serif title (cinema.css "Reels"); the whole title is the See all link when there is one. */
export function Reel({ n, title, onSeeAll, children }: { n?: number; title?: ReactNode; onSeeAll?: () => void; children: ReactNode }) {
  const t = useT()
  const staged = useStaged(children)
  const head = <>{n != null && <span aria-hidden className="cn-reel-n">{num(n)}</span>}<span className="cn-reel-t">{title}</span></>
  return (
    <section className="cn-reel -ms-[var(--gs)] -me-[var(--gx)]">
      {title && (
        <div className="ps-[var(--gs)] pe-[var(--gx)]">
          {onSeeAll ? (
            <button type="button" data-nav data-pill onClick={onSeeAll} aria-label={t("common.seeAll", { title: typeof title === "string" ? title : "" })} className="cn-reel-head cn-reel-link">
              {head}<span aria-hidden className="cn-reel-all">{t("cn.home.seeAll")}<ArrowRight className="rtl-flip size-4" /></span>
            </button>
          ) : <h2 className="cn-reel-head">{head}</h2>}
        </div>
      )}
      <div data-nav-group className="rail rail-in !mx-0">{staged}</div>
    </section>
  )
}

type Flags = ReturnType<typeof useCardFlags>
function CardReel({ n, title, onSeeAll, items, variant, pct, sub, open, flags }: { n: number; title: string; onSeeAll?: () => void; items: Item[]; variant: "wide" | "poster"; pct?: (i: Item) => number | undefined; sub: (i: Item) => string | undefined; open: (i: Item, from?: Item[]) => void; flags: Flags }) {
  const onOpen = useCallback((i: Item) => open(i, items), [open, items])
  return (
    <Reel n={n} title={title} onSeeAll={onSeeAll}>
      {items.map((i) => <Card key={i.id} item={i} variant={variant} pct={pct?.(i)} sub={sub(i)} onOpen={onOpen} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />)}
    </Reel>
  )
}

/**
 * The premiere: one featured title at a time across the first screen (backdrop, gold kicker, serif title, facts, plot, Play / More info / Watchlist),
 * and under it tonight's programme: numbered stubs, one per pick. Focusing (TV) or clicking a stub shows it, a second press opens it.
 * Rotates while focus and the pointer are elsewhere (never with motion off); phones swipe. Same data and behaviour as the Classic stage.
 */
function Premiere({ picks, watch, info, isFav, toggleFav }: { picks: HeroPick[]; watch: (i: Item) => void; info: (i: Item) => void; isFav: (i: Item) => boolean; toggleFav: (i: Item) => void }) {
  const t = useT()
  const { progress } = usePData()
  const [curId, setCurId] = useState<string>()
  const [hold, setHold] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const touch = useRef(0)
  const n = picks.length
  const idx = Math.max(0, picks.findIndex((x) => x.item.id === curId)) // by id: a watchlist toggle may reorder the picks
  const setCur = (i: number) => setCurId(picks[i]?.item.id)
  const pick = picks[idx]
  const item = pick?.item
  const layers = useLayers(item?.backdrop, item?.id ?? "")

  useEffect(() => {
    if (hold || n < 2) return
    const id = window.setTimeout(() => {
      if (document.documentElement.dataset.motion === "off" || document.hidden || !ref.current?.offsetParent) return
      setCurId(picks[(idx + 1) % n].item.id)
    }, ROTATE)
    return () => clearTimeout(id)
  }, [idx, hold, n, picks])
  useEffect(() => { const nb = picks[(idx + 1) % n]?.item.backdrop; if (nb && n > 1) new Image().src = nb }, [idx, n, picks]) // no empty frame on the crossfade

  if (!item) return null
  const p = progress[item.id]
  const resume = resumable(p) && !p.next
  const live = item.kind === "live"
  const fav = isFav(item)
  const f = facts(item)
  const main = live ? t("gtv.home.watchLive") : resume ? t("gtv.home.resume") : item.kind === "series" ? t("gtv.home.episodes") : t("common.play")
  const onTouchEnd = (e: TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touch.current
    if (Math.abs(dx) < 48 || n < 2) return
    setCur((idx + ((dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1) + n) % n)
  }

  return (
    <section ref={ref} aria-roledescription="carousel" aria-label={t("gtv.home.stage")}
      onFocus={(e) => { setHold(true); const sc = ref.current?.parentElement; if (sc && sc.scrollTop > 0 && e.target.matches(":focus-visible")) sc.scrollTo({ top: 0 }) }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold(false) }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && !ref.current?.contains(document.activeElement) && setHold(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX }} onTouchEnd={onTouchEnd}
      className="cn-premiere relative -ms-[var(--gs)] -me-[var(--gx)] flex flex-col justify-end overflow-hidden">
      <div aria-hidden className="cn-premiere-art">
        <div className="cn-premiere-layers absolute inset-0">
          {layers.map((l, i) => <img key={l.k} src={l.src} alt="" decoding="async" className={cn("absolute inset-0 size-full object-cover object-top", i > 0 && "m-fade")} />)}
        </div>
      </div>

      <div key={item.id} className="m-rise relative flex max-w-[min(100%,48rem)] flex-col ps-[var(--gs)] pe-[var(--gx)] pt-[calc(var(--content-t)+2rem)]">
        <span className="cn-kicker">{pick.kicker}</span>
        <h2 dir="auto" className="cn-premiere-title">{item.name}</h2>
        {f.length > 0 && (
          <div dir="auto" className="cn-facts">{f.map((x, i) => <span key={i}>{x}</span>)}</div>
        )}
        {resume && (
          <div className="mt-3 flex items-center gap-3 text-sm text-foreground/80">
            <div dir="ltr" className="h-[3px] w-40 overflow-hidden bg-[var(--fg-30)]"><div className="h-full bg-accent-blue" style={{ width: `${(p.pos / p.dur) * 100}%` }} /></div>
            {fmt.plural("gtv.minLeft", Math.max(1, Math.ceil((p.dur - p.pos) / 60)))}
          </div>
        )}
        {item.plot && <p dir="auto" className="cn-premiere-plot">{item.plot}</p>}
        <div className="-ms-1 mt-6 flex flex-wrap items-center gap-3 p-1">
          <Pill variant="primary" onClick={() => watch(item)} className="cn-cta">{live ? <Tv /> : <Play className="fill-current" />}{main}</Pill>
          {!live && <Pill onClick={() => info(item)} className="cn-cta cn-cta-ghost"><Info />{t("common.moreInfo")}</Pill>}
          <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} aria-pressed={fav} active={fav} onClick={() => toggleFav(item)} className="cn-icon-btn">
            {fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}
          </RoundButton>
        </div>
      </div>

      {n > 1 && (<>
          <div aria-hidden className="cn-programme-label relative mt-8 ps-[var(--gs)] pe-[var(--gx)]">{t("cn.home.programme")}</div>
          <div data-nav-group="memory" role="tablist" aria-label={t("cn.home.programme")} className="rail cn-programme relative !mx-0">
            {picks.map((x, i) => (
              <button key={x.item.id} type="button" data-nav data-pill role="tab" aria-selected={i === idx}
                onFocus={() => setCur(i)} onClick={() => (i === idx ? (x.item.kind === "live" ? watch(x.item) : info(x.item)) : setCur(i))}
                className="cn-stub">
                {i === idx && !hold && <span aria-hidden key={idx} className="cn-stub-tick" />}
                <span aria-hidden className="cn-stub-n">{num(i + 1)}</span>
                <span className="min-w-0">
                  <span dir="auto" className="cn-stub-t">{x.item.name}</span>
                  <span dir="auto" className="cn-stub-k">{x.kicker}</span>
                </span>
              </button>
            ))}
          </div>
      </>)}
    </section>
  )
}

function SkelPremiere() {
  return (
    <section aria-hidden className="cn-premiere relative -ms-[var(--gs)] -me-[var(--gx)] flex flex-col justify-end">
      <div className="flex flex-col gap-4 ps-[var(--gs)] pe-[var(--gx)]">
        <div className="skel h-3 w-28" />
        <div className="skel h-14 w-[min(80%,32rem)]" />
        <div className="skel h-4 w-60" />
        <div className="skel h-4 w-[min(90%,36rem)]" />
        <div className="mt-2 flex gap-3"><div className="skel h-12 w-40 rounded-full" /><div className="skel h-12 w-36 rounded-full" /></div>
      </div>
      <div className="rail !mx-0 mt-8 overflow-hidden">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skel h-16 w-56 shrink-0" />)}</div>
    </section>
  )
}

/** Nothing watched or saved yet and no picks: an empty theatre with three doors. */
function Welcome() {
  const t = useT()
  const go = useRoute((s) => s.reset)
  return (
    <div className="m-rise mx-auto flex max-w-xl flex-col items-center gap-5 py-[12vh] text-center">
      <span className="cn-kicker">{t("cn.home.tonight")}</span>
      <h2 className="cn-premiere-title">{t("gtv.home.welcome")}</h2>
      <p className="text-base text-muted-foreground">{t("gtv.home.empty")}</p>
      <div data-nav-group className="flex flex-wrap justify-center gap-3">
        <Pill variant="primary" data-autofocus onClick={() => go("live")}><Tv />{t("cn.tab.guide")}</Pill>
        <Pill onClick={() => go("movies")}><Film />{t("cn.tab.films")}</Pill>
        <Pill onClick={() => go("series")}><Clapperboard />{t("cn.tab.series")}</Pill>
      </div>
    </div>
  )
}

export default function Home() {
  const t = useT()
  const h = useHomeData()
  const left = useLeft()
  const flags = useCardFlags()
  const ready = h.status === "ready"
  const [allRails, setAllRails] = useState(false)
  useEffect(() => {
    if (!ready || allRails) return
    const id = requestAnimationFrame(() => startTransition(() => setAllRails(true)))
    return () => cancelAnimationFrame(id)
  }, [ready, allRails])
  const rails = allRails ? h.rails : h.rails.slice(0, FIRST_RAILS)
  const empty = !h.featured.length && !h.rails.some((r) => r.items.length)
  let reel = 0 // reel numbers follow what is actually shown

  return (
    <Shell page="home" title={h.sourceName ?? t("cn.tab.tonight")}>
      {h.status === "loading" && (
        <div role="status" aria-label={h.msg} className="under-top under-bleed -ms-[var(--gs)] -me-[var(--gx)] overflow-hidden ps-[var(--gs)] pe-[var(--gx)]">
          <SkelPremiere />
          <SkelRail variant="wide" n={6} />
          <div className="sr-only">{h.msg}</div>
        </div>
      )}
      {h.status === "error" && (
        <Empty><div className="flex flex-col items-center gap-4"><div className="text-destructive">{h.msg}</div>
          <div className="flex gap-3"><TvButton onClick={h.retry}>{t("gtv.home.retry")}</TvButton><TvButton variant="secondary" onClick={h.changeSource}>{t("gtv.home.changeSource")}</TvButton></div></div></Empty>
      )}
      {ready && (
        <div className="under-top under-bleed under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
          {empty ? <div className="pt-[var(--content-t)]"><Welcome /></div> : <Premiere picks={h.featured} watch={h.watch} info={h.info} isFav={h.isFav} toggleFav={h.toggleFav} />}
          {rails.map((r) => (
            <CardReel key={r.key} n={++reel} title={r.title} onSeeAll={r.seeAll} items={r.items} variant={r.card ?? r.kind} pct={r.pct} sub={r.pct ? left : (i) => r.sub?.(i)} open={h.open} flags={flags} />
          ))}
        </div>
      )}
    </Shell>
  )
}
