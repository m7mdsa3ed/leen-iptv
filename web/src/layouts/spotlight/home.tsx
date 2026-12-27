import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { create } from "zustand"
import { ChevronRight, Clapperboard, Film, Info, Play, Star, Tv } from "lucide-react"
import { cn } from "@/lib/utils"
import { Shell, TvButton, Empty, Logo, useCardFlags } from "@/components/tv/ui"
import { Art, Card, Pill, RoundButton, SkelRail, useStaged } from "@/components/gtv"
import type { Item } from "@/lib/types"
import { fmt, useT } from "@/lib/i18n"
import { isTv, useMode } from "@/lib/device"
import { usePData } from "@/lib/store"
import { useCatalog } from "@/lib/catalog"
import { resumable } from "@/lib/progress-pure"
import { useRoute } from "@/lib/nav"
import { wantMeta } from "@/lib/meta/queue"
import { openItemMenu } from "@/components/tv/card-menu"
import { useProgramme } from "@/player/programme"
import { fullArt } from "@/lib/art"
import { mmss } from "@/player/util"
import { useHomeData, type HeroPick, type HomeRail } from "../home-data"
import { useActiveFilter } from "../hooks/use-source-filter"
import { useUpNext, type UpNext } from "../hooks/use-up-next"
import { useLeft } from "../common/parts"
import { facts, useLayers } from "../common/stage"

const FIRST_BLOCKS = isTv ? 2 : 4 // rows painted on the first frame; the rest follow in a transition
const ROTATE = 9000 // ms per featured pick while nothing pins the spotlight
const OWN = ["cont", "favs", "live", "added"] // personal rails; every other home rail is a category (it becomes a hub tile)

/** The title the spotlight shows once a card on Home is focused or hovered. Set by delegation (data-id), so memoised cards never re-render for it. */
const useSpot = create<{ id?: string }>(() => ({}))

/** A home row: display-type title (the whole title is the See all link when there is one) over a .rail. */
function Row({ title, onSeeAll, children }: { title: string; onSeeAll?: () => void; children: ReactNode }) {
  const t = useT()
  const staged = useStaged(children)
  return (
    <section className="sp-row -ms-[var(--gs)] -me-[var(--gx)]">
      <div className="ps-[var(--gs)] pe-[var(--gx)]">
        {onSeeAll ? (
          <button type="button" data-nav data-pill onClick={onSeeAll} aria-label={t("common.seeAll", { title })} className="sp-row-head sp-row-link">{title}<ChevronRight aria-hidden className="rtl-flip" /></button>
        ) : <h2 className="sp-row-head">{title}</h2>}
      </div>
      <div data-nav-group className="rail rail-in !mx-0">{staged}</div>
    </section>
  )
}

type Flags = ReturnType<typeof useCardFlags>
function CardRow({ r, open, flags, left }: { r: HomeRail; open: (i: Item, from?: Item[]) => void; flags: Flags; left: (i: Item) => string | undefined }) {
  // a stable callback (r.items read through a ref): a catalog re-apply rebuilds the rails, and every Card is memoised on its props
  const items = useRef(r.items)
  items.current = r.items
  const onOpen = useCallback((i: Item) => open(i, items.current), [open])
  return (
    <Row title={r.title} onSeeAll={r.seeAll}>
      {r.items.map((i) => <Card key={i.id} item={i} variant={r.card ?? r.kind} pct={r.pct?.(i)} sub={r.pct ? left(i) : r.sub?.(i)} onOpen={onOpen} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />)}
    </Row>
  )
}

/** Top 10 tile: a big outlined rank numeral the poster overlaps (spotlight.css "Top 10"). */
const Rank = memo(function Rank({ item, n, onOpen }: { item: Item; n: number; onOpen: (i: Item) => void }) {
  const t = useT()
  useEffect(() => wantMeta(item), [item])
  return (
    <button type="button" data-nav data-card data-id={item.id} data-hold="" onContextMenu={(e) => { e.preventDefault(); openItemMenu(item, e.currentTarget, onOpen) }} onClick={() => onOpen(item)} aria-label={`${t("sp.home.rank", { n: fmt.digits(n) })}: ${item.name}`} className="sp-rank">
      <span aria-hidden className="sp-rank-n">{fmt.digits(n)}</span>
      <span data-tilewrap className="sp-rank-art">
        <Art item={item} variant="poster" data-tile className="rounded-[inherit]" />
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </span>
    </button>
  )
})

/** A category as a door (Disney+ hubs): the first title's backdrop under the category name; opens the category page. */
function Hub({ r }: { r: HomeRail }) {
  const t = useT()
  const first = r.items.find((i) => i.backdrop) ?? r.items[0]
  useEffect(() => wantMeta(first), [first])
  return (
    <button type="button" data-nav data-card onClick={r.seeAll} aria-label={t("common.seeAll", { title: r.title })} className="sp-hub">
      <span data-tilewrap className="relative block rounded-[inherit]">
        <Art item={first} variant="wide" data-tile className="rounded-[inherit]" />
        <span aria-hidden dir="auto" className="sp-hub-label">{r.title}</span>
        <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </span>
    </button>
  )
}

/** Live channel in the spotlight: what is on now, with its progress. */
function OnNow({ item }: { item: Item }) {
  const t = useT()
  const { current, pct } = useProgramme(item)
  if (!current) return null
  return (
    <div className="sp-onnow">
      <span className="sp-label">{t("sp.live.onNow")}</span>
      <span dir="auto" className="min-w-0 flex-1 truncate">{current.title}</span>
      <span dir="ltr" aria-hidden className="sp-track w-24"><span style={{ width: `${pct}%` }} /></span>
    </div>
  )
}

/**
 * The spotlight: the top of Home is whatever you are looking at. At rest it cycles the featured picks (dots under it); once a card below is
 * focused (D-pad / keyboard) or hovered (mouse), the backdrop and the copy follow that card, and Play / More info / Watchlist act on it.
 * A started show plays on from here: the button names the episode and the time in it.
 * The artwork layer sits behind the whole Home (it stays while the rows scroll over it). Phones: the picks only, swipe or tap a dot.
 */
function Spotlight({ picks, watch, info, isFav, toggleFav }: { picks: HeroPick[]; watch: (i: Item, next?: UpNext | null) => void; info: (i: Item) => void; isFav: (i: Item) => boolean; toggleFav: (i: Item) => void }) {
  const t = useT()
  const { progress } = usePData()
  const byId = useCatalog((s) => s.byId)
  const spotId = useSpot((s) => s.id)
  const pinned = spotId ? byId.get(spotId) : undefined
  const [curId, setCurId] = useState<string>()
  const [hold, setHold] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const touch = useRef(0)
  const n = picks.length
  const idx = Math.max(0, picks.findIndex((x) => x.item.id === curId))
  const setCur = (i: number) => { useSpot.setState({ id: undefined }); setCurId(picks[i]?.item.id) }
  const item = pinned ?? picks[idx]?.item
  const live = item?.kind === "live"
  const art = item && !live ? fullArt(item.backdrop) ?? item.logo : undefined
  const layers = useLayers(art, `${item?.id ?? ""}|${item?.backdrop ? 0 : 1}`)

  useEffect(() => {
    if (pinned || hold || n < 2) return
    const id = window.setTimeout(() => {
      if (document.documentElement.dataset.motion === "off" || document.hidden || !ref.current?.offsetParent) return
      setCurId(picks[(idx + 1) % n].item.id)
    }, ROTATE)
    return () => clearTimeout(id)
  }, [idx, hold, n, picks, pinned])
  useEffect(() => { const nb = fullArt(picks[(idx + 1) % n]?.item.backdrop); if (nb && n > 1) new Image().src = nb }, [idx, n, picks])

  const up = useUpNext(item)

  if (!item) return null
  const own = progress[item.id], started = !live && resumable(own)
  const p = up ? progress[up.ep.item.id] : own // a show: its episode's
  const resume = resumable(p) && !p.next
  const fav = isFav(item)
  const f = facts(item)
  const kicker = started ? t("common.continueWatching") : pinned
    ? live ? t("gtv.home.liveNow") : t(item.kind === "series" ? "sp.kind.series" : "sp.kind.movie")
    : picks[idx].kicker
  const code = up && t("hooks.detail.code", { s: up.ep.season, e: up.ep.num })
  const main = live ? t("gtv.home.watchLive")
    : code ? t(resume ? "gtv.detail.resumeEp" : "gtv.detail.playEp", { code })
    : up === null ? t(resume ? "gtv.home.resume" : "nav.menu.playNext")
    : item.kind === "series" ? t("gtv.home.episodes")
    : t(resume ? "gtv.home.resume" : "common.play")
  const time = resume && (up || item.kind === "movie") ? mmss(p.pos) : ""

  return (
    <>
      <div aria-hidden className="sp-art">
        {layers.map((l, i) => <img key={l.k} src={l.src} alt="" decoding="async" data-poster={l.k.endsWith("|1") ? "" : undefined} className={cn("sp-art-img", i > 0 && "m-fade")} />)}
      </div>
      <section ref={ref} aria-label={t("gtv.home.stage")} className="sp-spot"
        onFocus={(e) => { setHold(true); const sc = ref.current?.parentElement; if (sc && sc.scrollTop > 0 && e.target.matches(":focus-visible")) sc.scrollTo({ top: 0 }) }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold(false) }}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && !ref.current?.contains(document.activeElement) && setHold(false)}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) >= 48 && n > 1) setCur((idx + ((dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1) + n) % n) }}>
        {/* keyed: the copy rises in per title; the buttons below are NOT keyed, so a focused button keeps focus when the title changes */}
        <div key={item.id} className="m-rise sp-spot-body">
          <span className="sp-eyebrow">{kicker}</span>
          {live && <div className="sp-spot-logo"><Logo item={item} className="size-full object-contain p-[10%]" /></div>}
          <h2 dir="auto" className="sp-title">{item.name}</h2>
          {f.length > 0 && <div dir="auto" className="sp-facts">{f.map((x, i) => <span key={i} className="sp-fact">{x}</span>)}</div>}
          {live && <OnNow item={item} />}
          {resume && (
            <div className="sp-resume">
              <span dir="ltr" aria-hidden className="sp-track w-40"><span style={{ width: `${(p.pos / p.dur) * 100}%` }} /></span>
              {fmt.plural("gtv.minLeft", Math.max(1, Math.ceil((p.dur - p.pos) / 60)))}
            </div>
          )}
          {item.plot && <p dir="auto" className="sp-plot">{item.plot}</p>}
        </div>
        <div data-nav-group className="sp-actions">
          <Pill variant="primary" onClick={() => watch(item, up)} className="sp-play">{live ? <Tv /> : <Play className="fill-current" />}<span className="truncate">{main}{time && <> · <bdi dir="ltr" className="tabular-nums">{time}</bdi></>}</span></Pill>
          {!live && <Pill onClick={() => info(item)} className="sp-ghost"><Info />{t("common.moreInfo")}</Pill>}
          <RoundButton label={t(fav ? "common.removeFav" : "common.addFav")} aria-pressed={fav} active={fav} onClick={() => toggleFav(item)} className="sp-round">
            <Star className={fav ? "fill-current text-accent-blue" : undefined} />
          </RoundButton>
        </div>
        {n > 1 && (
          // pointer / touch only: on TV the picks rotate by themselves and the rows below pin the spotlight
          <div role="tablist" aria-label={t("gtv.home.stage")} className="sp-dots">
            {picks.map((x, i) => (
              <button key={x.item.id} type="button" role="tab" tabIndex={isTv ? -1 : 0} aria-selected={!pinned && i === idx} aria-label={x.item.name} onClick={() => setCur(i)} className="sp-dot" />
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function SkelSpot() {
  return (
    <section aria-hidden className="sp-spot">
      <div className="flex flex-col gap-4">
        <div className="skel h-3 w-28" />
        <div className="skel h-16 w-[min(80%,34rem)]" />
        <div className="flex gap-2"><div className="skel h-6 w-14" /><div className="skel h-6 w-14" /><div className="skel h-6 w-24" /></div>
        <div className="skel h-4 w-[min(90%,36rem)]" />
        <div className="mt-2 flex gap-3"><div className="skel h-12 w-40 rounded-full" /><div className="skel h-12 w-36 rounded-full" /></div>
      </div>
    </section>
  )
}

/** Nothing watched, saved or featured yet: three doors. */
function Welcome() {
  const t = useT()
  const go = useRoute((s) => s.reset)
  return (
    <div className="m-rise mx-auto flex max-w-xl flex-col items-center gap-5 py-[14vh] text-center">
      <span className="sp-eyebrow">{t("sp.home.start")}</span>
      <h2 className="sp-title">{t("gtv.home.welcome")}</h2>
      <p className="text-base text-muted-foreground">{t("gtv.home.empty")}</p>
      <div data-nav-group className="flex flex-wrap justify-center gap-3">
        <Pill variant="primary" data-autofocus onClick={() => go("live")} className="sp-play"><Tv />{t("nav.live")}</Pill>
        <Pill onClick={() => go("movies")}><Film />{t("nav.movies")}</Pill>
        <Pill onClick={() => go("series")}><Clapperboard />{t("nav.shows")}</Pill>
      </div>
    </div>
  )
}

type Block = { k: string; type: "rail"; r: HomeRail } | { k: string; type: "top"; items: Item[] } | { k: string; type: "hubs"; rails: HomeRail[] }

/** Home's rows, in the user's order (Settings > Navigation): personal rails, the Top 10 of the newest titles just before Recently added, and every
    category rail folded into ONE row of hub tiles where the first of them stood. */
function useBlocks(rails: HomeRail[]): Block[] {
  const t = useT()
  return useMemo(() => {
    const added = rails.find((r) => r.key === "added")
    const top = added ? added.items.filter((i) => Number(i.rating) > 0).sort((a, b) => Number(b.rating) - Number(a.rating)).slice(0, 10) : []
    const cats = rails.filter((r) => !OWN.includes(r.key) && r.seeAll && r.items.length)
    const out: Block[] = []
    for (const r of rails) {
      if (!OWN.includes(r.key)) { if (cats.length && !out.some((b) => b.type === "hubs")) out.push({ k: "hubs", type: "hubs", rails: cats }); continue }
      if (r.key === "added" && top.length >= 5) out.push({ k: "top", type: "top", items: top })
      if (r.parts) { for (const x of r.parts) out.push({ k: x.key, type: "rail", r: { ...r, ...x } }); continue }
      if (r.key === "favs") {
        // the TV app's two rows: titles as posters, channels as logo tiles
        const vod = r.items.filter((i) => i.kind !== "live"), live = r.items.filter((i) => i.kind === "live")
        if (vod.length) out.push({ k: "favs", type: "rail", r: { ...r, title: t("common.favorites"), card: "poster", items: vod } })
        if (live.length) out.push({ k: "favch", type: "rail", r: { ...r, key: "favch", title: t("sp.home.favChannels"), card: "wide", items: live } })
        continue
      }
      out.push({ k: r.key, type: "rail", r })
    }
    return out
  }, [rails, t])
}

export default function Home() {
  const t = useT()
  const h = useHomeData()
  const left = useLeft()
  const flags = useCardFlags()
  const mode = useMode()
  const empty = !h.featured.length && !h.rails.some((r) => r.items.length)
  const filter = useActiveFilter()
  // the picked source has nothing yet while it is still coming: a skeleton, not the "nothing here" doors
  const coming = useCatalog((c) => empty && filter.some((id) => !!c.sources[id]?.wait?.length))
  const ready = h.status === "ready" && !coming
  const blocks = useBlocks(h.rails)
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!ready || all) return
    const id = requestAnimationFrame(() => startTransition(() => setAll(true)))
    return () => cancelAnimationFrame(id)
  }, [ready, all])
  const shown = all ? blocks : blocks.slice(0, FIRST_BLOCKS)
  useEffect(() => () => useSpot.setState({ id: undefined }), []) // a fresh Home starts on the featured picks

  // focus / hover on any card pins the spotlight to it, after a short settle so a run of D-pad presses does not swap the artwork per card passed
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const pin = (el: EventTarget | null, ms: number) => {
    const id = (el as Element | null)?.closest?.("[data-card][data-id]")?.getAttribute("data-id")
    if (!id) return
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { if (useSpot.getState().id !== id) useSpot.setState({ id }) }, ms)
  }

  return (
    <Shell page="home" title={h.sourceName ?? t("nav.home")}>
      {(h.status === "loading" || coming) && (
        <div role="status" aria-label={h.msg} className="under-top under-bleed -ms-[var(--gs)] -me-[var(--gx)] overflow-hidden ps-[var(--gs)] pe-[var(--gx)]">
          <SkelSpot />
          <SkelRail variant="wide" n={6} />
          <div className="sr-only">{h.msg}</div>
        </div>
      )}
      {h.status === "error" && (
        <Empty><div className="flex flex-col items-center gap-4"><div className="text-destructive">{h.msg}</div>
          <div className="flex gap-3"><TvButton onClick={h.retry}>{t("gtv.home.retry")}</TvButton><TvButton variant="secondary" onClick={h.changeSource}>{t("gtv.home.changeSource")}</TvButton></div></div></Empty>
      )}
      {ready && (
        <>
          <div className="sp-home under-top under-bleed under-bottom relative z-[1] -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]"
            onScroll={(e) => { const el = e.currentTarget, deep = el.scrollTop > el.clientHeight * 0.35; if ((el.dataset.deep === "") !== deep) { if (deep) el.dataset.deep = ""; else delete el.dataset.deep } }}
            onFocus={mode === "mobile" ? undefined : (e) => pin(e.target, isTv ? 220 : 120)}
            onMouseOver={mode === "desktop" ? (e) => pin(e.target, 160) : undefined}>
            {empty ? <div className="pt-[var(--content-t)]"><Welcome /></div> : <Spotlight picks={h.featured} watch={h.watch} info={h.info} isFav={h.isFav} toggleFav={h.toggleFav} />}
            {shown.map((b) => b.type === "rail" ? <CardRow key={b.k} r={b.r} open={h.open} flags={flags} left={left} />
              : b.type === "top" ? (
                <Row key={b.k} title={t("sp.home.top10")}>{b.items.map((i, n) => <Rank key={i.id} item={i} n={n + 1} onOpen={h.open} />)}</Row>
              ) : (
                <Row key={b.k} title={t("sp.home.hubs")}>{b.rails.map((r) => <Hub key={r.key} r={r} />)}</Row>
              ))}
          </div>
        </>
      )}
    </Shell>
  )
}
