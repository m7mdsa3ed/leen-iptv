import { useEffect, useRef, useState, type TouchEvent } from "react"
import { Bookmark, BookmarkCheck, Info, Play, Tv } from "lucide-react"
import { cn } from "@/lib/utils"
import { Art, Pill, RoundButton } from "@/components/gtv"
import { fmt, useT } from "@/lib/i18n"
import { useMode } from "@/lib/device"
import { usePData } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import type { Item } from "@/lib/types"
import type { HeroPick } from "../home-data"
import { facts, useLayers } from "../common/stage"

const ROTATE = 9000 // ms per pick while nothing inside the hero has focus or the pointer

/**
 * Classic Home hero: a SPLIT panel. The text sits on a solid surface at the inline start (kicker, condensed title, facts, plot, actions,
 * then a numbered index of the other picks); the artwork fills the other side in a framed window. Focusing (TV) or clicking (desktop) an
 * index entry shows it; OK / a second click opens it. Rotates by itself while focus and the pointer are elsewhere (not with motion off).
 * Phones: the art stacks above the text; swipe or the numbers switch picks.
 */
export function Stage({ picks, watch, info, isFav, toggleFav }: { picks: HeroPick[]; watch: (i: Item) => void; info: (i: Item) => void; isFav: (i: Item) => boolean; toggleFav: (i: Item) => void }) {
  const t = useT()
  const mobile = useMode() === "mobile"
  const { progress } = usePData()
  const [curId, setCurId] = useState<string>()
  const [hold, setHold] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const touch = useRef(0)
  const n = picks.length
  const idx = Math.max(0, picks.findIndex((x) => x.item.id === curId)) // by id: a watchlist toggle can reorder the picks
  const setCur = (i: number) => setCurId(picks[i]?.item.id)
  const pick = picks[idx]
  const item = pick?.item
  const back = item?.backdrop
  const layers = useLayers(back, item?.id ?? "")

  useEffect(() => {
    if (hold || n < 2) return
    const id = window.setTimeout(() => {
      if (document.documentElement.dataset.motion === "off" || document.hidden || !ref.current?.offsetParent) return
      setCurId(picks[(idx + 1) % n].item.id)
    }, ROTATE)
    return () => clearTimeout(id)
  }, [idx, hold, n, picks])
  useEffect(() => { const nb = picks[(idx + 1) % n]?.item.backdrop; if (nb && n > 1) new Image().src = nb }, [idx, n, picks])

  if (!item) return null
  const p = progress[item.id]
  const resume = resumable(p) && !p.next
  const left = resume ? Math.max(1, Math.ceil((p.dur - p.pos) / 60)) : 0
  const live = item.kind === "live"
  const fav = isFav(item)
  const f = facts(item)
  const main = live ? t("gtv.home.watchLive") : resume ? t("gtv.home.resume") : item.kind === "series" ? t("gtv.home.episodes") : t("common.play")
  const num = (i: number) => fmt.digits(String(i + 1).padStart(2, "0"))
  const onTouchEnd = (e: TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touch.current
    if (Math.abs(dx) < 48 || n < 2) return
    const d = (dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1
    setCur((idx + d + n) % n)
  }

  return (
    <section
      ref={ref}
      aria-roledescription="carousel"
      aria-label={t("gtv.home.stage")}
      onFocus={(e) => {
        setHold(true)
        const sc = ref.current?.parentElement
        if (sc && sc.scrollTop > 0 && e.target.matches(":focus-visible")) sc.scrollTo({ top: 0 })
      }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold(false) }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && !ref.current?.contains(document.activeElement) && setHold(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX }}
      onTouchEnd={onTouchEnd}
      className="cl-hero"
    >
      {/* the art window (end side; phones: on top) */}
      <div aria-hidden className="cl-hero-art">
        {layers.map((l, i) => <img key={l.k} src={l.src} alt="" decoding="async" className={cn("absolute inset-0 size-full object-cover object-top", i > 0 && "m-fade")} />)}
        {!back && (
          <div key={item.id} className="m-fade absolute inset-0 grid place-items-center p-8">
            <Art item={item} variant={live ? "wide" : "poster"} className={cn("rounded-lg shadow-2xl", live ? "w-[min(80%,26rem)]" : "h-[85%] w-auto")} />
          </div>
        )}
        <span className="cl-hero-kind">{t(live ? "nav.live" : item.kind === "series" ? "gtv.detail.seriesLabel" : "gtv.detail.movieLabel")}</span>
      </div>

      {/* the text panel (start side) */}
      <div className="cl-hero-text">
        <div key={item.id} className="m-rise flex min-w-0 flex-col gap-3">
          <span className="cl-kicker">{pick.kicker}</span>
          <h2 dir="auto" className="cl-hero-title">{item.name}</h2>
          {f.length > 0 && (
            <div dir="auto" className="cl-facts">{f.map((x, i) => <span key={i}>{x}</span>)}</div>
          )}
          {resume && (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <div dir="ltr" className="h-1 w-32 overflow-hidden rounded-full bg-[var(--fg-10)]"><div className="h-full bg-accent-blue" style={{ width: `${(p.pos / p.dur) * 100}%` }} /></div>
              {fmt.plural("gtv.minLeft", left)}
            </div>
          )}
          {item.plot && <p dir="auto" className="line-clamp-3 max-w-xl text-base leading-relaxed text-foreground/75">{item.plot}</p>}
          <div data-nav-group className="-ms-1 mt-1 flex flex-wrap items-center gap-2 p-1">
            <Pill variant="primary" onClick={() => watch(item)} className="min-h-12 px-6">{live ? <Tv /> : <Play className="fill-current" />}{main}</Pill>
            {!live && <Pill onClick={() => info(item)} className="min-h-12"><Info />{t("common.moreInfo")}</Pill>}
            <RoundButton label={t(fav ? "gtv.home.removeWatchlist" : "gtv.home.addWatchlist")} aria-pressed={fav} active={fav} onClick={() => toggleFav(item)}>
              {fav ? <BookmarkCheck className="text-accent-blue" /> : <Bookmark />}
            </RoundButton>
          </div>
        </div>

        {n > 1 && (
          <div data-nav-group="memory" role="tablist" aria-label={t("gtv.home.stage")} className="cl-index">
            {picks.map((x, i) => (
              <button key={x.item.id} data-nav data-pill role="tab" aria-selected={i === idx} aria-label={x.item.name} title={mobile ? undefined : x.item.name}
                onFocus={() => setCur(i)} onClick={() => (i === idx ? (x.item.kind === "live" ? watch(x.item) : info(x.item)) : setCur(i))} className="cl-index-item">
                <span dir="ltr">{num(i)}</span>
                {i === idx && !hold && <span aria-hidden key={idx} className="cl-tick" />}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

/** Same footprint as the hero, while the catalog loads. */
export function SkelStage() {
  return (
    <section aria-hidden className="cl-hero">
      <div className="cl-hero-art skel" />
      <div className="cl-hero-text">
        <div className="flex flex-col gap-4">
          <div className="skel h-3 w-28 rounded-full" />
          <div className="skel h-14 w-[min(90%,26rem)] rounded-lg" />
          <div className="skel h-3 w-48 rounded-full" />
          <div className="skel h-3 w-[min(95%,30rem)] rounded-full" />
          <div className="mt-2 flex gap-2"><div className="skel h-12 w-36 rounded-full" /><div className="skel h-12 w-32 rounded-full" /></div>
        </div>
      </div>
    </section>
  )
}
