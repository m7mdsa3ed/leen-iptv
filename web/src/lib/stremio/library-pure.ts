// A Stremio account's library entries: how they read and what watching turns them into. A port of
// tv/crates/leen-stremio (library.rs, watched.rs), which follows stremio-core, so Stremio's own apps go on from here.
// Every change starts from the entry as the account has it and touches only what it is about. Pure: `node scripts/stremio.check.ts`.
import { isObj, isOut, keyOf, releasedMs, showOrder, watchOrder, type Meta, type Obj, type Video } from "./core-pure.ts"

/** Watched for this share of its length, a title counts as seen. */
const SEEN = 0.7
/** Left past this share, it is done with: a show goes on to the next episode. */
const CREDITS = 0.9
/** How often what is playing is written, as Stremio does (ms). */
export const EVERY = 180_000
/** The fastest a title plays here. */
const FASTEST = 2
const MOST_BYTES = 64 * 1024

/* ---------- watched episodes: `{last id}:{how many up to it}:{base64 of zlib bits}` ---------- */
async function through(bytes: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream, most: number) {
  const reader = new Blob([bytes]).stream().pipeThrough(t).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value); size += value.length
    if (size > most) { await reader.cancel(); break }
  }
  const out = new Uint8Array(Math.min(size, most))
  let at = 0
  for (const c of chunks) { out.set(c.subarray(0, out.length - at), at); at += Math.min(c.length, out.length - at) }
  return out
}
async function unpack(s: string): Promise<Uint8Array | null> {
  try { return await through(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream("deflate"), MOST_BYTES) } catch { return null }
}
export type Watched = { ids: string[]; seen: boolean[] }
/** null: what is kept does not fit this list of episodes, so nothing is known, and writing it anew would lose what is there. */
export async function readWatched(kept: string | undefined, ids: string[]): Promise<Watched | null> {
  const me = { ids, seen: ids.map(() => false) }
  if (!kept) return me
  // the episode's own id has colons too
  const b = kept.lastIndexOf(":"), a = b > 0 ? kept.lastIndexOf(":", b - 1) : -1
  if (a < 0) return null
  const bits = await unpack(kept.slice(b + 1)), count = kept.slice(a + 1, b)
  if (!bits || !/^\d+$/.test(count)) return null
  if (bits.every((x) => x === 0)) return me
  const at = ids.indexOf(kept.slice(0, a)), upto = Number(count)
  if (at < 0 || upto < 1) return null
  const moved = upto - 1 - at
  me.seen = ids.map((_, n) => { const i = n + moved; return i >= 0 && ((bits[i >> 3] ?? 0) >> (i % 8) & 1) === 1 })
  return me
}
export async function packWatched(w: Watched): Promise<string> {
  const last = Math.max(0, w.seen.lastIndexOf(true))
  const bytes = new Uint8Array(Math.ceil(w.seen.length / 8))
  w.seen.forEach((s, n) => { if (s) bytes[n >> 3] |= 1 << (n % 8) })
  const packed = await through(bytes, new CompressionStream("deflate"), MOST_BYTES)
  return `${w.ids[last] ?? "undefined"}:${last + 1}:${btoa(String.fromCharCode(...packed))}`
}

/* ---------- entries ---------- */
const str = (o: Obj, k: string) => (typeof o[k] === "string" && o[k] ? (o[k] as string) : undefined)
export const n = (o: Obj, k: string) => { const v = o[k]; return typeof v === "number" && v > 0 ? Math.trunc(v) : 0 }
const flag = (o: Obj, k: string) => o[k] === true
export const iso = (ms: number) => new Date(ms).toISOString()
const ms = (s: string | undefined) => { const t = s ? Date.parse(s) : NaN; return Number.isNaN(t) ? undefined : t }
export const state = (o: Obj): Obj => (isObj(o.state) ? o.state : (o.state = {}) as Obj)

/** What an entry says that the app shows. offset (ms) 1 = at the start of the episode that comes next. */
export type Title = {
  id: string; type: string; name: string; poster?: string
  kept: boolean; goingOn: boolean; offset: number; duration: number; video?: string; times: number; watched?: string
  changed: number; at: number // ms
}
export function readTitle(o: Obj): Title | null {
  const s = isObj(o.state) ? o.state : {}, hints = isObj(o.behaviorHints) ? o.behaviorHints : {}
  const id = str(o, "_id"), type = str(o, "type")
  if (!id || !type) return null
  const removed = flag(o, "removed"), offset = n(s, "timeOffset"), changed = ms(str(o, "_mtime")) ?? 0
  const live = type === "tv" || flag(hints, "isLive")
  return {
    id, type, name: str(o, "name") ?? "", poster: str(o, "poster"), kept: !removed,
    goingOn: (!removed || flag(o, "temp")) && offset > 0 && !live && type !== "other",
    offset, duration: n(s, "duration"), video: str(s, "video_id"), times: n(s, "timesWatched"), watched: str(s, "watched"),
    changed, at: ms(str(s, "lastWatched")) ?? changed,
  }
}
export const titleKey = (t: Title) => keyOf(t.type, t.id)

/** What is played, as the account names it. A film's video is the title itself. */
export type Playing = { type: string; id: string; video: string; name?: string }

/** An entry for a title the account has none of: only remembered, until it is put in the library. */
export function newEntry(p: Playing, m: Meta | undefined, now: number): Obj {
  const name = m?.name ?? p.name
  if (!name) throw new Error("no addon has the show's details")
  const shape = m?.posterShape === "square" || m?.posterShape === "landscape" ? m.posterShape : "poster"
  return {
    _id: p.id, type: p.type, name, poster: m?.poster ?? null, posterShape: shape, removed: true, temp: true, _ctime: iso(now), _mtime: iso(now),
    state: { lastWatched: iso(now), timeWatched: 0, timeOffset: 0, overallTimeWatched: 0, timesWatched: 0, flaggedWatched: 0, duration: 0, video_id: null, watched: null, noNotif: false },
    behaviorHints: { defaultVideoId: m?.defaultVideoId ?? null, featuredVideoId: null, hasScheduledVideos: m?.hasScheduledVideos ?? false },
  }
}

/** false: what is kept does not fit the show's list, and was left as it is. */
async function setSeen(s: Obj, videos: Video[], ids: string[], on: boolean) {
  const w = await readWatched(str(s, "watched"), watchOrder(videos))
  if (!w) return false
  for (const id of ids) { const at = w.ids.indexOf(id); if (at >= 0) w.seen[at] = on }
  s.watched = await packWatched(w)
  return true
}
/** The episode after the one at `at`, if it is out. The specials do not follow a season. */
function next(order: Video[], at: number, now: number): Video | undefined {
  const season = (v: Video) => (v.episode !== undefined ? v.season ?? 0 : 0)
  const v = order[at + 1]
  return v && (season(v) !== 0 || season(order[at]) === 0) && isOut(v, now) ? v : undefined
}
const goTo = (s: Obj, video: string) => Object.assign(s, { video_id: video, timeWatched: 0, flaggedWatched: 0, timeOffset: 1 })

/** Where `video` is now; `played` = ms of it watched since the last write. */
export type Spot = { video: string; pos: number; dur: number; played: number }
export async function played(o: Obj, at: Spot, m: Meta | undefined, now: number) {
  const s = state(o)
  if (str(s, "video_id") !== at.video) { goTo(s, at.video); s.duration = 0 } // the length of the one before
  const watched = n(s, "timeWatched") + at.played
  s.timeWatched = watched
  s.overallTimeWatched = n(s, "overallTimeWatched") + at.played
  s.timeOffset = Math.max(1, at.pos) // never 0 while it plays: that takes it out of Continue watching
  if (at.dur > 0) s.duration = at.dur
  s.lastWatched = iso(now)
  const dur = n(s, "duration")
  if (!n(s, "flaggedWatched") && dur > 0 && watched > dur * SEEN) {
    s.flaggedWatched = 1
    s.timesWatched = n(s, "timesWatched") + 1
    if (m) await setSeen(s, m.videos, [at.video], true)
  }
  if (flag(o, "temp") && !n(s, "timesWatched")) o.removed = true // watched without being in the library: remembered, not added
  if (flag(o, "removed")) o.temp = true
}
/** It is closed: at its end, a show goes on to the next episode and a film is done with. */
export function left(o: Obj, m: Meta | undefined, now: number) {
  const s = state(o), pos = n(s, "timeOffset"), dur = n(s, "duration")
  if (!dur || pos <= dur * CREDITS) return
  s.timeOffset = 0
  const order = m ? showOrder(m.videos) : []
  const at = order.findIndex((v) => v.id === str(s, "video_id"))
  const v = at >= 0 ? next(order, at, now) : undefined
  if (v) goTo(s, v.id)
}
export function markTitle(o: Obj, on: boolean, now: number) {
  const s = state(o)
  if (on) Object.assign(s, { timesWatched: n(s, "timesWatched") + 1, lastWatched: iso(now), timeOffset: 0 })
  else s.timesWatched = 0
}
/** Marks episodes of a show. false: nothing was changed (they do not fit the show's list). */
export async function markVideos(o: Obj, ids: string[], on: boolean, m: Meta, now: number): Promise<boolean> {
  const s = state(o)
  if (!(await setSeen(s, m.videos, ids, on))) return false
  if (!on) return true
  const order = showOrder(m.videos)
  const last = [...order].reverse().find((v) => ids.includes(v.id))
  const out = last && releasedMs(last)
  if (out !== undefined && (ms(str(s, "lastWatched")) ?? -Infinity) < out) s.lastWatched = iso(out)
  // the show was at one of them: on to the first after it that is left to watch
  let at = order.findIndex((v) => v.id === str(s, "video_id"))
  if (at < 0 || !ids.includes(order[at].id)) return true
  const w = await readWatched(str(s, "watched"), watchOrder(m.videos))
  for (;;) {
    const v = next(order, at, now)
    if (!v) { s.timeOffset = 0; return true }
    if (!w?.seen[w.ids.indexOf(v.id)]) { goTo(s, v.id); return true }
    at++
  }
}

/** What plays, between two writes. */
export class Watching {
  video: string
  pos: number
  at: number
  played = 0
  any = false
  written: number
  paused = false
  constructor(video: string, pos: number, now: number) { this.video = video; this.pos = pos; this.at = now; this.written = now }
  /** The position moved on to `pos`: by playing, as far as time allows; the rest is a jump. */
  moved(pos: number, now: number) {
    const played = Math.max(0, Math.min(pos - this.pos, (now - this.at) * FASTEST))
    this.played += played
    this.any ||= played > 0
    this.pos = pos
    this.at = now
  }
}
