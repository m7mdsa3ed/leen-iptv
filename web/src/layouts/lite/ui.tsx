import { memo, useEffect, useRef, useState } from "react"
import { ArrowLeft, Lock, Star } from "lucide-react"
import { Logo, Pending } from "@/components/tv/ui"
import { useCatalog, useLoadMsg } from "@/lib/catalog"
import { isTv, useMode } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import { wantMeta } from "@/lib/meta/queue"
import type { Item } from "@/lib/types"

/** Row height (px, before the TV scale VList applies) of every list: matches --lt-row-h in lite.css. */
export const useRowH = () => { const m = useMode(); return m === "tv" ? 68 : m === "mobile" ? 60 : 56 }

/** A value waited on for a moment, so a run of D-pad presses does not fetch a guide per channel passed. */
export function useSettled<T>(v: T, ms: number) {
  const [s, setS] = useState(v)
  useEffect(() => { const id = window.setTimeout(() => setS(v), ms); return () => clearTimeout(id) }, [v, ms])
  return s
}

/** Wrap a VList: when `key` changes (another category, order...) its scroller goes back to the top. */
export function useTopOn(key: string) {
  const ref = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const s = ref.current?.querySelector<HTMLElement>("[data-vscroll]")
    if (s) s.scrollTop = 0
  }, [key])
  return ref
}

/** Second line of a title row: year, rating, category. */
export function facts(i: Item) {
  const n = Number(i.rating)
  const r = i.rating && Number.isFinite(n) ? (n > 0 ? fmt.decimal(n) : "") : i.rating
  return [i.year && fmt.digits(i.year), r && `\u2605 ${r}`, i.group].filter(Boolean).join("  \u00b7  ")
}

/**
 * The one list row of the layout: a small thumbnail (poster 2:3, channel logo), the title, one line of facts, then flags and progress.
 * Minimal DOM (a button, an img, two text spans); thumbnails ask for the smallest image size. A shown movie/show is queued for metadata like a Card.
 */
export const TitleRow = memo(function TitleRow({ item, onOpen, sub, pct, fav, locked }: { item: Item; onOpen: (i: Item) => void; sub?: string; pct?: number; fav?: boolean; locked?: boolean }) {
  const t = useT()
  useEffect(() => wantMeta(item), [item])
  const live = item.kind === "live"
  return (
    <button type="button" data-nav data-pill data-id={item.id} onClick={() => onOpen(item)} className="lt-row">
      <Logo w={live ? 96 : 64} item={item} className={live ? "lt-logo" : "lt-thumb"} />
      <span className="lt-row-main">
        <span dir="auto" className="lt-row-title">{item.name}</span>
        <span dir="auto" className="lt-sub">{sub ?? facts(item)}</span>
      </span>
      {locked && <Lock aria-label={t("lt.row.locked")} className="lt-flag" />}
      {fav && <Star aria-label={t("lt.row.fav")} className="lt-flag lt-fav" />}
      {pct != null && pct > 0 && <span className="lt-pct">{t("lt.pct", { n: fmt.number(Math.min(100, Math.round(pct))) })}</span>}
    </button>
  )
})

/** Page head: optional Back (pointer devices; TV uses the Back key), a kicker, the title, a count. */
export function Head({ title, count, kicker, back }: { title: string; count?: string; kicker?: string; back?: () => void }) {
  const t = useT()
  return (
    <div className="lt-head">
      {!isTv && back && <button type="button" data-nav data-pill onClick={back} aria-label={t("gtv.back")} title={t("gtv.back")} className="lt-icon"><ArrowLeft aria-hidden className="rtl-flip" /></button>}
      <div className="min-w-0 flex-1">
        {kicker && <div className="lt-kicker">{kicker}</div>}
        <h2 dir="auto" className="lt-title">{title}</h2>
      </div>
      {count && <span className="lt-count">{count}</span>}
    </div>
  )
}

/** Catalog loading: one line of text (no skeletons); a failure shows the shared reason + Retry. */
export function Loading() {
  const status = useCatalog((s) => s.status)
  const msg = useLoadMsg()
  const t = useT()
  if (status === "error") return <Pending />
  return <div role="status" aria-busy className="lt-loading"><span aria-hidden className="lt-dot" /><span dir="auto" className="truncate">{msg ? `${msg}...` : t("common.loading")}</span></div>
}
