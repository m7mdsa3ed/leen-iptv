/** Pure player feature logic (node scripts/player.check.ts): skip markers, trickplay thumbnails, the TV seek ramp, touch gestures
    and live catch-up. Nothing here touches the DOM, React or the network. */

/* ---------- skip markers (intro / credits / recap ...) ---------- */

export type MarkerKind = "intro" | "credits" | "recap" | "preview" | "commercial"
/** One span of the title, in seconds. `guess` = no marker from the server: the fixed intro window. */
export type Marker = { kind: MarkerKind; start: number; end: number; guess?: boolean }

type J = Record<string, unknown>
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN)
const ok = (m: Marker) => Number.isFinite(m.start) && Number.isFinite(m.end) && m.end - m.start >= 2 && m.start >= 0
const sortM = (l: Marker[]) => l.filter(ok).sort((a, b) => a.start - b.start)

/** Plex `Marker` entries of a metadata item (`includeMarkers=1`): type intro | credits, offsets in ms. */
export function plexMarkers(meta: J | undefined): Marker[] {
  const raw = Array.isArray(meta?.Marker) ? (meta!.Marker as J[]) : []
  return sortM(raw.flatMap((m) => {
    const type = String(m.type ?? "")
    const kind: MarkerKind | null = type === "intro" ? "intro" : type === "credits" ? "credits" : type === "commercial" ? "commercial" : null
    return kind ? [{ kind, start: num(m.startTimeOffset) / 1000, end: num(m.endTimeOffset) / 1000 }] : []
  }))
}

const JF_KIND: Record<string, MarkerKind> = { intro: "intro", outro: "credits", recap: "recap", preview: "preview", commercial: "commercial" }
const TICKS = 10_000_000
/** Jellyfin 10.10 `/MediaSegments/{id}` answer: Items[] with Type Intro | Outro | Recap | Preview | Commercial, ticks. */
export function jellyfinSegments(r: J | undefined): Marker[] {
  const raw = Array.isArray(r?.Items) ? (r!.Items as J[]) : []
  return sortM(raw.flatMap((m) => {
    const kind = JF_KIND[String(m.Type ?? "").toLowerCase()]
    return kind ? [{ kind, start: num(m.StartTicks) / TICKS, end: num(m.EndTicks) / TICKS }] : []
  }))
}

/** No markers from the server (Xtream / M3U episodes): the fixed window the old Skip intro button used, 0:20 - 4:00 on episodes
    longer than 15 minutes, skipping 85 s. Never auto-skipped (it is a guess). */
export const INTRO_GUESS: Marker = { kind: "intro", start: 20, end: 240, guess: true }
export const GUESS_SKIP = 85
export function markersFor(server: Marker[], o: { episode: boolean; dur: number }): Marker[] {
  if (server.length) return server
  return o.episode && o.dur > 15 * 60 ? [INTRO_GUESS] : []
}

/** The marker the playhead is inside (the Skip button for it shows), or null. Credits that run to the end are still a marker:
    the player turns their Skip into "Next episode" when there is one. */
export function activeMarker(list: Marker[], cur: number): Marker | null {
  for (const m of list) if (cur >= m.start && cur < m.end - 0.5) return m
  return null
}

/** Where Skip lands: the end of the marker (a guess skips GUESS_SKIP from where you are, never past its window + the skip). */
export const skipTarget = (m: Marker, cur: number) => (m.guess ? cur + GUESS_SKIP : m.end)

/** Credits that start within the last 15 % of the title (or the last 4 minutes): the Next card can come up there instead of at
    the fixed lead before the end. Returns the second it should appear, or null for the old rule. */
export function creditsAt(list: Marker[], dur: number): number | null {
  if (!(dur > 0)) return null
  const c = list.find((m) => m.kind === "credits" && !m.guess)
  if (!c) return null
  return c.start >= dur * 0.85 || dur - c.start <= 240 ? c.start : null
}

/* ---------- trickplay (scrubber thumbnails) ---------- */

/** A sprite sheet grid: `tiles` thumbnails per sheet, `cols` x `rows`, one every `every` seconds, each `w` x `h` px. */
export type Sheet = { cols: number; rows: number; w: number; h: number; every: number }

/** Jellyfin 10.9 `Trickplay` on an item: { <mediaSourceId>: { <width>: { Width, Height, TileWidth, TileHeight, ThumbnailCount, Interval } } }.
    Picks the width closest to `want` (320 on TV, 240 elsewhere). null when the server has none for this file. */
export function jellyfinTrickplay(item: J | undefined, mediaSourceId: string, want = 320): (Sheet & { width: number }) | null {
  const tp = item?.Trickplay as Record<string, Record<string, J>> | undefined
  const bySize = tp?.[mediaSourceId] ?? (tp ? Object.values(tp)[0] : undefined)
  if (!bySize) return null
  const widths = Object.keys(bySize).map(Number).filter((n) => n > 0).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))
  const w = widths[0]
  if (!w) return null
  const r = bySize[String(w)]
  const cols = num(r.TileWidth), rows = num(r.TileHeight), every = num(r.Interval) / 1000
  const tw = num(r.Width), th = num(r.Height)
  if (!(cols > 0 && rows > 0 && every > 0 && tw > 0 && th > 0)) return null
  return { width: w, cols, rows, w: tw, h: th, every }
}

/** Which sheet and which tile of it shows second `t`, with the tile's offset in px. */
export function tileAt(s: Sheet, t: number): { sheet: number; x: number; y: number } {
  const i = Math.max(0, Math.floor(t / s.every))
  const per = s.cols * s.rows
  const k = i % per
  return { sheet: Math.floor(i / per), x: (k % s.cols) * s.w, y: Math.floor(k / s.cols) * s.h }
}

/** Plex / Roku BIF index file: "\x89BIF\r\n\x1a\n", version, count at 12, interval ms at 16 (0 = 1000), then (timestamp, offset)
    pairs from byte 64; the last pair's offset ends the last image. Returns each JPEG's byte range and the interval in seconds. */
export function parseBif(b: Uint8Array): { every: number; frames: [number, number][] } | null {
  const MAGIC = [0x89, 0x42, 0x49, 0x46, 0x0d, 0x0a, 0x1a, 0x0a]
  if (b.length < 64 || MAGIC.some((x, i) => b[i] !== x)) return null
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const count = dv.getUint32(12, true)
  const every = (dv.getUint32(16, true) || 1000) / 1000
  const frames: [number, number][] = []
  for (let i = 0; i < count; i++) {
    const at = 64 + i * 8
    if (at + 16 > b.length) break
    const start = dv.getUint32(at + 4, true), end = dv.getUint32(at + 12, true)
    if (end <= start || end > b.length) break
    frames.push([start, end])
  }
  return frames.length ? { every, frames } : null
}

/* ---------- TV seek ramp ---------- */

/** D-pad seek on the scrubber: each press (or key repeat) in the same direction moves further, so holding Right crosses a two-hour
    film in seconds. Steps in seconds by press count; reset when the direction changes or the key rests SEEK_COMMIT_MS. */
export const SEEK_STEPS = [10, 10, 10, 20, 30, 30, 60, 60, 120, 120, 300] as const
export const SEEK_COMMIT_MS = 700
export const seekStep = (n: number) => SEEK_STEPS[Math.min(Math.max(0, n), SEEK_STEPS.length - 1)]

/** The pending target after one more press: clamped to the title, from `base` (where the previous press left it). */
export function nextSeek(base: number, dir: 1 | -1, presses: number, dur: number): number {
  const to = base + dir * seekStep(presses)
  return Math.min(Math.max(0, to), dur > 0 ? Math.max(0, dur - 1) : to)
}

/* ---------- touch gestures ---------- */

export type Gesture = "none" | "seek" | "volume" | "bright"
/** What a drag that started at (x0, y0) of a w x h surface becomes, once it moved `dx`, `dy` px. A short move is still undecided
    ("none"); horizontal = seek (VOD only); vertical on the start half = brightness, on the end half = volume (physical sides:
    the media is left-to-right). */
export function classify(o: { x0: number; w: number; dx: number; dy: number; live: boolean }): Gesture {
  const ax = Math.abs(o.dx), ay = Math.abs(o.dy)
  if (Math.max(ax, ay) < 14) return "none"
  if (ax > ay * 1.3) return o.live ? "none" : "seek"
  if (ay > ax * 1.3) return o.x0 < o.w / 2 ? "bright" : "volume"
  return "none"
}
/** A horizontal seek drag: the full width is 90 s (or the whole title when shorter), finer near the start of the drag. */
export const dragSeconds = (dx: number, w: number, dur: number) => {
  const span = Math.min(90, dur || 90)
  const f = dx / Math.max(1, w)
  return Math.round(Math.sign(f) * Math.pow(Math.abs(f), 1.2) * span * 1.6)
}
/** A vertical drag of `dy` px over a surface `h` tall: a level change, up = more; full height = the whole range. */
export const dragLevel = (from: number, dy: number, h: number) => Math.min(1, Math.max(0, from - dy / Math.max(1, h * 0.8)))

/* ---------- live catch-up (Xtream tv_archive) ---------- */

/** Xtream timeshift wants the start as the server's local time "YYYY-MM-DD:HH-MM". The short EPG gives UTC stamps plus
    `start` in the server's zone; `offsetMin` = server minus UTC (from the listing), so the same wall clock is rebuilt here. */
export function shiftStamp(ms: number, offsetMin: number): string {
  const d = new Date(ms + offsetMin * 60_000)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}:${p(d.getUTCHours())}-${p(d.getUTCMinutes())}`
}
/** The server's zone offset from one listing: its `start` text ("2026-11-26 21:00:00", server time) against `start_timestamp` (UTC s). */
export function serverOffset(startText: unknown, startTs: unknown): number {
  const ts = num(startTs)
  const m = typeof startText === "string" ? startText.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/) : null
  if (!m || !Number.isFinite(ts)) return 0
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  return Math.round((wall - ts * 1000) / 60_000 / 15) * 15 // whole quarter hours
}
/** Minutes a catch-up stream needs to cover from `startMs` to now (+2 for the provider's own slack), capped at the archive depth. */
export const shiftMinutes = (startMs: number, now: number, days: number) => Math.max(1, Math.min(days * 1440, Math.ceil((now - startMs) / 60_000) + 2))
