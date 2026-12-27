import { useEffect, useState } from "react"
import { sourceOf, useSourceOf } from "@/lib/sources"
import { useApp } from "@/lib/store"
import { jellyfinPrograms } from "@/lib/jellyfin"
import { xtreamShortEpg } from "@/lib/xtream"
import { logQuiet } from "@/lib/errlog"
import type { Item } from "@/lib/types"
import { serverOffset } from "./features-pure"

/** `tz` = the Xtream server's zone offset in minutes (catch-up URLs are in server time). */
export type Programme = { title: string; start: number; end: number; plot?: string; tz?: number }
type Raw = Record<string, unknown>

const time = (v: unknown): number => {
  if (typeof v === "number" || (typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v))) { const n = Number(v); return n > 1e12 ? n : n * 1000 }
  const n = typeof v === "string" ? Date.parse(v) : NaN
  return Number.isFinite(n) ? n : 0
}
const fromXtream = (x: Raw): Programme => ({ title: String(x.title ?? x.name ?? ""), start: time(x.start_timestamp ?? x.start), end: time(x.stop_timestamp ?? x.end_timestamp ?? x.stop ?? x.end), plot: x.description ? String(x.description) : undefined, tz: serverOffset(x.start, x.start_timestamp) })
const fromJellyfin = (x: Raw): Programme => ({ title: String(x.Name ?? ""), start: time(x.StartDate), end: time(x.EndDate), plot: x.Overview ? String(x.Overview) : undefined })
const valid = (x: Programme) => !!x.title && x.start > 0 && x.end > x.start

/** A channel's programmes from now on, in order; [] when its source has no guide. */
export async function programmesOf(item: Item): Promise<Programme[]> {
  const src = sourceOf(item), { proxy } = useApp.getState().settings
  if (!item.sid || (src?.type !== "xtream" && src?.type !== "jellyfin")) return []
  const list = src.type === "xtream" ? (await xtreamShortEpg(src, proxy, item.sid)).map(fromXtream) : (await jellyfinPrograms(src, proxy, item.sid)).map(fromJellyfin)
  return list.filter(valid).sort((a, b) => a.start - b.start)
}
export const nowNext = (rows: Programme[], now: number) => {
  const current = rows.find((x) => x.start <= now && x.end > now)
  return { current, next: rows.find((x) => x.start >= (current?.end ?? now)) }
}

/** Now / next on a channel (Xtream short EPG or Jellyfin guide), refreshed every 5 minutes; nothing when the source has no guide.
    `on` false = no request (a channel row that is not focused). */
export function useProgramme(item: Item, on = true) {
  const source = useSourceOf(item)
  const proxy = useApp((s) => s.settings.proxy)
  const [rows, setRows] = useState<Programme[]>([])
  const [ready, setReady] = useState(false) // the guide answered (or there is none to ask): "no guide" vs still loading
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    let alive = true
    setRows([]); setReady(false)
    if (!on || item.kind !== "live" || !item.sid || (source?.type !== "xtream" && source?.type !== "jellyfin")) { setReady(true); return }
    const load = () => programmesOf(item).then((list) => { if (alive) setRows(list) }, logQuiet("Programme guide", "network"))
      .finally(() => { if (alive) setReady(true) })
    void load()
    const id = window.setInterval(() => void load(), 5 * 60_000)
    return () => { alive = false; clearInterval(id) }
  }, [item.id, item.sid, source?.id, proxy, on]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id) }, []) // the progress bar moves
  const { current, next } = nowNext(rows, now)
  return { ready, current, next, pct: current ? Math.max(0, Math.min(100, ((now - current.start) / (current.end - current.start)) * 100)) : 0 }
}
