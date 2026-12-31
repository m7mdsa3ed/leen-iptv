// Pure sync core (no alias imports, no DOM) so `node scripts/sync.check.ts` can run it.
// Everything is a flat map of timestamped entities; merge = per-key last-writer-wins with tombstones.
export type Ent = { t: number; del?: 1; v?: unknown }
export type Prog = { pos: number; dur: number; t: number; next?: 1 }
export type Day = { sec: number; sessions: number; live: number; movie: number; series: number }
/** A TV's MCP server, on or off and its secret: set on that TV or from any other device. */
export type McpAccess = { on: boolean; token: string }
/** Where it is reached. Only the TV itself writes this, so its address changing never undoes a switch made elsewhere. */
export type McpDevice = { name: string; url: string }
/** keys: p/<profileId> s/<sourceId> x/<sourceId> (a Stremio source) f/<profileId>/<itemId> r/<profileId>/<itemId> l/<profileId>/<list> t/<profileId>/<provider:teamId> m/<titleKey> g/<logoKey> c/<setting> u/<titleKey> a/<deviceId> d/<deviceId> */
export type Snapshot = { v: 1; e: Record<string, Ent>; progress: Record<string, Prog>; days: Record<string, Day> }
/** local stamp bookkeeping: h = hash of the value when it was last stamped */
export type Stamp = { t: number; del?: 1; h: string }

/** Minutes this device's clock is off the server's, or 0 when within `max` ms. Stamps are last-writer-wins, so a skewed clock would win or lose edits it shouldn't. */
export const clockSkewMin = (server: number, now: number, max = 120000) => (Math.abs(server - now) > max ? Math.round(Math.abs(server - now) / 60000) : 0)

/** What a merge changed on this device: entities that differ from local (added, edited or removed), by kind. Progress and watch days are left out (they change on every play elsewhere). */
export function mergeSummary(local: Snapshot, merged: Snapshot) {
  const n = { sources: 0, profiles: 0, other: 0 }
  for (const k in merged.e) {
    const a = local.e[k], b = merged.e[k]
    if (a && a.t === b.t && !!a.del === !!b.del) continue
    n[k[0] === "s" || k[0] === "x" ? "sources" : k[0] === "p" ? "profiles" : "other"]++
  }
  return n
}

export const emptySnap = (): Snapshot => ({ v: 1, e: {}, progress: {}, days: {} })

export function stable(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stable).join(",")}]`
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(",")}}`
  }
  return JSON.stringify(x) ?? "null"
}

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length }

const pickEnt = (a: Ent, b: Ent): Ent => {
  if (a.t !== b.t) return a.t > b.t ? a : b
  if (!!a.del !== !!b.del) return a.del ? a : b // delete wins a tie
  return stable(a) >= stable(b) ? a : b
}
const pickProg = (a: Prog, b: Prog): Prog => (a.t !== b.t ? (a.t > b.t ? a : b) : stable(a) >= stable(b) ? a : b)
const maxDay = (a: Day, b: Day): Day => ({ sec: Math.max(a.sec, b.sec), sessions: Math.max(a.sessions, b.sessions), live: Math.max(a.live, b.live), movie: Math.max(a.movie, b.movie), series: Math.max(a.series, b.series) })

function mergeMap<T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T) {
  const o: Record<string, T> = { ...a }
  for (const k in b) o[k] = k in a ? pick(a[k], b[k]) : b[k]
  return o
}

export const merge = (a: Snapshot, b: Snapshot): Snapshot => ({ v: 1, e: mergeMap(a.e, b.e, pickEnt), progress: mergeMap(a.progress, b.progress, pickProg), days: mergeMap(a.days, b.days, maxDay) })

// ---- app state <-> flat entities ----
type P = { id: string }
export type AppSlice = {
  profiles: P[]
  sources: P[]
  data: Record<string, { favs: string[]; recents: string[]; progress: Record<string, Prog>; lists?: { name: string; items: string[] }[] }>
  settings: { theme?: unknown; trackHistory?: unknown; meta?: unknown; metaMatch?: Record<string, string | { id: string }>; logoMatch?: Record<string, string>; unmatched?: Record<string, string>; mcpAccess?: Record<string, McpAccess>; mcpDevices?: Record<string, McpDevice> } & Partial<Record<DisplayKey, unknown>>
}
/** Display preferences that follow the account. Only written once set (an untouched device never overwrites a customised one); "reset" stores an empty value, not undefined. */
export const DISPLAY_KEYS = ["cardSize", "gridSize", "cardInfo", "epView", "startPage", "homeOrder", "homeHide", "catNav", "nextBanner", "autoNext", "noAutoShows", "playerHide", "playerSize", "playerBar", "colorTheme", "subs", "notify", "autoMeta", "metaPosters", "sharedMeta"] as const
type DisplayKey = (typeof DISPLAY_KEYS)[number]
export const RECENTS_MAX = 40

type Src = P & { type?: string; server?: string; url?: string; user?: string; userId?: string; serverId?: string; conns?: unknown[]; localServer?: string; remoteServer?: string; addons?: string[]; login?: { authKey: string; email: string; addons: string[] }; torrentServer?: string }
/** Plex/Jellyfin sources with several addresses re-pick `server` per device (home Wi-Fi vs away), so it is not part of the change hash and a merge never overwrites this device's pick. */
const autoServer = (x: Src) => !!(x.conns?.length || x.localServer || x.remoteServer)
const srcKey = (x: Src) => [x.type, x.serverId || (x.server || x.url || "").toLowerCase().replace(/\/+$/, ""), x.userId || x.user || x.login?.email || x.addons?.join(" ") || ""].join("|")
/* A Stremio source goes under `x/<id>`, not `s/<id>`: a build that cannot open one leaves that alone, keeping it in the cloud. It is in no
   source order either (those builds write the order too): it keeps its place on each device. tv/crates/leen-sync does the same. */
const isStremio = (x: P) => (x as Src).type === "stremio"
/** What is sent of one: the torrent server is an address on this device's own network. */
const sent = (x: Src) => (x.torrentServer === undefined ? x : { ...x, torrentServer: undefined })
/** What makes it changed: not the account's addon list, which each device reads for itself. */
const stremioHash = (x: Src) => hash(stable(x.login ? { ...sent(x), login: { ...x.login, addons: undefined } } : sent(x)))
/** The source as another device has it, with what is this device's own. */
const here = (x: Src, l?: Src): Src => ({
  ...x,
  ...(l?.torrentServer ? { torrentServer: l.torrentServer } : {}),
  ...(x.login && l?.login?.authKey === x.login.authKey ? { login: { ...x.login, addons: l.login.addons } } : {}),
})
/** How many sources are copies of another (same account on the same server), e.g. the same provider added by hand on two devices. */
export const dupSources = (list: P[]) => list.length - new Set((list as Src[]).map(srcKey)).size

/** Current synced values keyed like Snapshot.e, with a hash for change detection. */
export function flatten(s: AppSlice): Record<string, { h: string; v?: unknown }> {
  const o: Record<string, { h: string; v?: unknown }> = {}
  const put = (k: string, v: unknown) => { o[k] = { h: hash(stable(v)), v } }
  s.profiles.forEach((p) => put(`p/${p.id}`, p))
  const synced = s.sources.filter((x) => !isStremio(x))
  for (const x of s.sources) if (isStremio(x)) o[`x/${x.id}`] = { h: stremioHash(x as Src), v: sent(x as Src) }
  synced.forEach((x) => { o[`s/${x.id}`] = { h: hash(stable(autoServer(x as Src) ? { ...x, server: undefined } : x)), v: x } })
  for (const pid in s.data) {
    if (!s.profiles.some((p) => p.id === pid)) continue
    const d = s.data[pid]
    d.favs.forEach((id) => (o[`f/${pid}/${id}`] = { h: "1" }))
    d.recents.forEach((id, i) => (o[`r/${pid}/${id}`] = { h: i === 0 ? "0" : "1" })) // re-pushing to the top restamps
    for (const l of d.lists ?? []) put(`l/${pid}/${encodeURIComponent(l.name)}`, l.items) // one entity per custom live list (name rides in the key)
  }
  put("c/theme", s.settings.theme ?? null)
  put("c/trackHistory", s.settings.trackHistory ?? null)
  put("c/meta", s.settings.meta ?? null)
  for (const k of DISPLAY_KEYS) if (s.settings[k] !== undefined) put(`c/${k}`, s.settings[k])
  for (const k in s.settings.metaMatch ?? {}) put(`m/${encodeURIComponent(k)}`, s.settings.metaMatch![k]) // one entity per manual TMDB match: two devices matching different titles both keep theirs
  for (const k in s.settings.logoMatch ?? {}) put(`g/${encodeURIComponent(k)}`, s.settings.logoMatch![k]) // one entity per manual channel logo
  for (const k in s.settings.unmatched ?? {}) put(`u/${encodeURIComponent(k)}`, s.settings.unmatched![k]) // one entity per title no provider knew (value = item id)
  for (const k in s.settings.mcpAccess ?? {}) put(`a/${encodeURIComponent(k)}`, s.settings.mcpAccess![k])
  for (const k in s.settings.mcpDevices ?? {}) put(`d/${encodeURIComponent(k)}`, s.settings.mcpDevices![k])
  put("c/sourceOrder", synced.map((x) => x.id))
  return o
}

/** Diff current state against stamps: new/changed -> t=now, vanished -> tombstone. Returns a new map (or the same one if nothing changed). */
export function stamp(e: Record<string, Stamp>, flat: Record<string, { h: string }>, now: number): Record<string, Stamp> {
  let out = e
  const set = (k: string, v: Stamp) => { if (out === e) out = { ...e }; out[k] = v }
  for (const k in flat) { const c = e[k]; if (!c || c.del || c.h !== flat[k].h) set(k, { t: now, h: flat[k].h }) }
  for (const k in e) if (!(k in flat) && !e[k].del) set(k, { t: now, del: 1, h: "" })
  return out
}

const TOMB_TTL = 180 * 864e5
/** Local state + stamps -> snapshot. */
export function buildSnapshot(s: AppSlice, st: Record<string, Stamp>, days: Record<string, Day>, now: number): Snapshot {
  const flat = flatten(s)
  const e: Record<string, Ent> = {}
  for (const k in st) {
    const x = st[k]
    if (x.del) { if (now - x.t < TOMB_TTL) e[k] = { t: x.t, del: 1 } } else if (k in flat) e[k] = { t: x.t, v: flat[k].v ?? null }
  }
  const progress: Record<string, Prog> = {}
  for (const pid in s.data) if (s.profiles.some((p) => p.id === pid)) for (const id in s.data[pid].progress) progress[`${pid}/${id}`] = s.data[pid].progress[id]
  return { v: 1, e, progress, days }
}

const split = (k: string) => { const i = k.indexOf("/", 2); return [k.slice(2, i), k.slice(i + 1)] as const }

/** Merged snapshot -> new app slice (keeps local ordering, new things appended) + the stamps that describe it. */
export function applySnapshot(cur: AppSlice, m: Snapshot): { slice: AppSlice; days: Record<string, Day>; stamps: Record<string, Stamp> } {
  const alive = (k: string) => (m.e[k] && !m.e[k].del ? m.e[k] : null)
  const ids = (pre: string) => Object.keys(m.e).filter((k) => k.startsWith(pre) && alive(k)).map((k) => k.slice(2))
  const ordered = (list: P[], pre: string, order?: string[]) => {
    const want = new Set(ids(pre))
    const have = list.filter((x) => want.has(x.id)).map((x) => x.id)
    const seq = order ? [...order.filter((id) => want.has(id)), ...have.filter((id) => !order.includes(id))] : have
    const rest = [...want].filter((id) => !seq.includes(id)).sort()
    return [...seq, ...rest].map((id) => alive(pre + id)!.v as P)
  }
  const profiles = ordered(cur.profiles, "p/")
  const orderEnt = alive("c/sourceOrder")
  const sources = ordered(cur.sources, "s/", Array.isArray(orderEnt?.v) ? (orderEnt!.v as string[]) : undefined).map((x) => {
    const l = (cur.sources as Src[]).find((y) => y.id === x.id)
    return l?.server && autoServer(x as Src) ? { ...x, server: l.server } : x // keep this device's active address
  })
  // Stremio sources: each keeps its place here (removed elsewhere = gone), one new to this device goes last
  cur.sources.forEach((x, n) => {
    if (!isStremio(x) || m.e[`x/${x.id}`]?.del) return
    const got = alive(`x/${x.id}`)
    sources.splice(Math.min(n, sources.length), 0, got ? here(got.v as Src, x as Src) : x)
  })
  const mine = new Set(cur.sources.map((x) => x.id))
  for (const id of ids("x/").sort()) if (!mine.has(id)) sources.push(alive(`x/${id}`)!.v as P)
  const pset = new Set(profiles.map((p) => p.id))
  const data: AppSlice["data"] = {}
  for (const p of profiles) data[p.id] = { favs: [], recents: [], progress: {}, lists: [] }
  const favT: Record<string, [string, number][]> = {}, recT: Record<string, [string, number][]> = {}
  for (const k in m.e) {
    const x = alive(k)
    if (!x || (k[0] !== "f" && k[0] !== "r") || k[1] !== "/") continue
    const [pid, id] = split(k)
    if (!pset.has(pid)) continue
    ;(k[0] === "f" ? favT : recT)[pid] = [...((k[0] === "f" ? favT : recT)[pid] ?? []), [id, x.t]]
  }
  const localIdx = (pid: string, key: "favs" | "recents", id: string) => { const i = cur.data[pid]?.[key].indexOf(id) ?? -1; return i < 0 ? 1e9 : i }
  for (const pid of pset) {
    // newest first; equal stamps keep this device's order
    const by = (key: "favs" | "recents") => (x: [string, number], y: [string, number]) => y[1] - x[1] || localIdx(pid, key, x[0]) - localIdx(pid, key, y[0]) || (x[0] < y[0] ? -1 : 1)
    data[pid].favs = (favT[pid] ?? []).sort(by("favs")).map((x) => x[0])
    data[pid].recents = (recT[pid] ?? []).sort(by("recents")).slice(0, RECENTS_MAX).map((x) => x[0])
  }
  // custom live lists: the name rides in the key, the value is the channel id array
  const listT: Record<string, { name: string; items: string[] }[]> = {}
  for (const k in m.e) {
    if (k[0] !== "l" || k[1] !== "/") continue
    const x = alive(k)
    if (!x) continue
    const [pid, enc] = split(k)
    if (!pset.has(pid)) continue
    ;(listT[pid] ??= []).push({ name: decodeURIComponent(enc), items: Array.isArray(x.v) ? (x.v as string[]) : [] })
  }
  for (const pid of pset) {
    const local = (cur.data[pid]?.lists ?? []).map((l) => l.name) // keep this device's order, new lists appended by name
    const want = new Map((listT[pid] ?? []).map((l) => [l.name, l]))
    data[pid].lists = [...local.filter((n) => want.has(n)), ...[...want.keys()].filter((n) => !local.includes(n)).sort()].map((n) => want.get(n)!)
  }
  for (const k in m.progress) {
    const [pid, id] = [k.slice(0, k.indexOf("/")), k.slice(k.indexOf("/") + 1)]
    if (pset.has(pid)) data[pid].progress[id] = m.progress[k]
  }
  const settings = { ...cur.settings }
  for (const key of ["theme", "trackHistory", "meta", ...DISPLAY_KEYS] as const) {
    const x = alive(`c/${key}`)
    if (x) (settings as Record<string, unknown>)[key] = x.v === null ? undefined : x.v
  }
  // manual TMDB matches: the title key rides in the key, the value is the TMDB id ("Back to automatic" = tombstone)
  const metaMatch: Record<string, string | { id: string }> = {}
  for (const k in m.e) {
    const x = k.startsWith("m/") && alive(k)
    const v = x ? (x.v as { id?: unknown } | string) : undefined
    if (typeof v === "string" || (v && typeof v.id === "string")) metaMatch[decodeURIComponent(k.slice(2))] = v as string | { id: string } // id, or id + display info
  }
  settings.metaMatch = Object.keys(metaMatch).length ? metaMatch : undefined
  const logoMatch: Record<string, string> = {}
  for (const k in m.e) {
    const x = k.startsWith("g/") && alive(k)
    if (x && typeof x.v === "string") logoMatch[decodeURIComponent(k.slice(2))] = x.v
  }
  settings.logoMatch = Object.keys(logoMatch).length ? logoMatch : undefined
  const unmatched: Record<string, string> = {}
  for (const k in m.e) {
    const x = k.startsWith("u/") && alive(k)
    if (x && typeof x.v === "string") unmatched[decodeURIComponent(k.slice(2))] = x.v
  }
  settings.unmatched = Object.keys(unmatched).length ? unmatched : undefined
  const perDevice = <T>(pre: "a/" | "d/") => {
    const out: Record<string, T> = {}
    for (const k in m.e) {
      const x = k.startsWith(pre) && alive(k)
      if (x && x.v && typeof x.v === "object" && !Array.isArray(x.v)) out[decodeURIComponent(k.slice(2))] = x.v as T
    }
    return Object.keys(out).length ? out : undefined
  }
  settings.mcpAccess = perDevice<McpAccess>("a/")
  settings.mcpDevices = perDevice<McpDevice>("d/")
  const slice = { profiles, sources, data, settings }
  const flat = flatten(slice)
  const stamps: Record<string, Stamp> = {}
  for (const k in m.e) {
    const x = m.e[k]
    if (x.del) stamps[k] = { t: x.t, del: 1, h: "" }
    else if (k in flat) stamps[k] = { t: x.t, h: flat[k].h } // alive but orphaned/capped entries are dropped
  }
  const days: Record<string, Day> = {}
  for (const k in m.days) if (pset.has(k.slice(0, k.indexOf("/")))) days[k] = m.days[k]
  return { slice, days, stamps }
}
