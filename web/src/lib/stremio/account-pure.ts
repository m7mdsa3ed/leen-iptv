// The settings of a signed-in Stremio account: its addons, catalog order and stream filters. Reading them, and changing
// one thing, as stremio-core does (content_settings_bucket.rs, update_content_settings.rs, stream_presets/).
// A write replaces the whole list in every Stremio app, so: read fresh, change one thing, send the rest as it was
// received, keep a copy first, and never write on doubt. Also what this device keeps of it.
// Pure (no '@/' imports, no DOM): `node scripts/stremio-account.check.ts`.
import { addonUrl, isObj, text, usable, type Obj, type Stream } from "./core-pure.ts"

export type Why = "read" | "ended" | "changed" | "unconfirmed" | "backup" | "order" | "badOrder" | "badFilters" | "lastFilter" | "lastAddon" | "required" | "notAllowed" | "noName" | "noWords"
/** A change that was not made, or not confirmed. It says why and nothing else: no address, key or server message. */
export class Refused extends Error {
  why: Why
  constructor(why: Why) { super(`Stremio account: ${why}`); this.name = "Refused"; this.why = why }
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
/** Equal as JSON, whatever order the keys are in. */
const same = (a: unknown, b: unknown) => {
  const flat = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
  return flat(a) === flat(b)
}

/* ---------- what Stremio answers ---------- */
/** An entry of the addon collection, as received: fields that are not named here go back with it. */
export type Entry = Obj & { transportUrl: string; manifest: Obj }
/** null: not understood, so nothing may be written from it. */
export function readCollection(v: unknown): Entry[] | null {
  const a = isObj(v) ? v.addons : undefined
  return Array.isArray(a) && a.length > 0 && a.every((e) => isObj(e) && typeof e.transportUrl === "string" && isObj(e.manifest)) ? (a as Entry[]) : null
}

export type Rights = { premiumExpire?: string; features: Obj; canManage: boolean }
export type User = Rights & { id: string; weights: unknown; presets: unknown } // the last two as received; null = none
export function readUser(v: unknown): User | null {
  if (!isObj(v) || typeof v._id !== "string" || !v._id) return null
  const prefs = v.premiumPrefs ?? {}, features = v.features ?? {}
  if (!isObj(prefs) || !isObj(features)) return null
  const mine = isObj(prefs.userProfiles) ? prefs.userProfiles[v._id] : undefined
  return {
    id: v._id, premiumExpire: typeof v.premium_expire === "string" ? v.premium_expire : undefined, features,
    canManage: !(isObj(mine) && mine.canManageAddons === false), weights: prefs.catalogWeights ?? null, presets: prefs.streamPresets ?? null,
  }
}
export function allowed(r: Rights, now: number) {
  const premium = Date.parse(r.premiumExpire ?? "") > now
  return { order: premium || r.features.catalogWeights === true, filter: premium || r.features.streamPresets === true, manage: r.canManage }
}

/* ---------- addons ---------- */
/** The entries Leen can use, each once: the ones listed. */
export function listed(entries: Entry[]): Entry[] {
  const seen = new Set<string>()
  return entries.filter((e) => usable([e.transportUrl]).length > 0 && !seen.has(e.transportUrl) && !!seen.add(e.transportUrl))
}
export const isProtected = (e: Entry) => isObj(e.flags) && e.flags.protected === true

/** `beside` = the listed neighbour the screen showed it changing places with. */
export type AddonChange = { url: string; by: -1 | 1; beside: string } | { url: string; remove: true }
export function changedAddons(entries: Entry[], c: AddonChange): Entry[] {
  if ("remove" in c) {
    const hit = entries.filter((e) => e.transportUrl === c.url)
    if (!hit.length) throw new Refused("changed")
    if (hit.some(isProtected)) throw new Refused("required")
    if (hit.length === entries.length) throw new Refused("lastAddon")
    return entries.filter((e) => e.transportUrl !== c.url)
  }
  const list = listed(entries), at = list.findIndex((e) => e.transportUrl === c.url)
  const it = list[at], other = list[at + c.by]
  if (!it || !other || other.transportUrl !== c.beside) throw new Refused("changed")
  // the two change places; what is not listed stays where it is
  const next = entries.slice(), i = entries.indexOf(it), j = entries.indexOf(other)
  next[i] = other
  next[j] = it
  return next
}

/* ---------- catalog order ---------- */
export const GROUPS = ["board", "search", "streams"] as const // Home, Search, and one Stremio orders that Leen only keeps
export type Group = (typeof GROUPS)[number]
export type Weight = number | [number, string]
export type Weights = Obj & Partial<Record<Group, Weight[]>>
const isWeight = (w: unknown) => Number.isInteger(w) || (Array.isArray(w) && w.length === 2 && Number.isInteger(w[0]) && typeof w[1] === "string")
/** {} where none are saved. null: not understood. */
export function readWeights(v: unknown): Weights | null {
  if (v === null || v === undefined) return {}
  return isObj(v) && GROUPS.every((g) => v[g] === undefined || (Array.isArray(v[g]) && (v[g] as unknown[]).every(isWeight))) ? (v as Weights) : null
}

/** A catalog's place in a default list (for `streams`, an addon's). */
export type Cat = { key: string; url: string; type: string; id: string; name?: string; addon: string }
export type Lists = Record<Group | "legacy", Cat[]>
export const catKey = (url: string, type: string, id: string) => `${url}\n${type}\n${id}`
const hostOf = (url: string) => { try { return new URL(url).host } catch { return "addon" } }

/** The lists saved numbers count in: from the manifests in the collection, every entry, hidden ones too. */
export function lists(entries: Entry[]): Lists {
  const out: Lists = { board: [], search: [], streams: [], legacy: [] }
  const urls = new Set<string>()
  for (const { transportUrl: url, manifest: m } of entries) {
    if (urls.has(url)) continue
    urls.add(url)
    const resources = Array.isArray(m.resources) ? m.resources.map((r: unknown) => (isObj(r) ? r.name : r)) : []
    const addon = text(m.name) ?? hostOf(url), meta = resources.includes("catalog") || resources.includes("meta")
    if (resources.includes("stream")) out.streams.push({ key: url, url, type: "", id: "", addon })
    const seen = new Set<string>()
    for (const c of Array.isArray(m.catalogs) ? (m.catalogs as unknown[]) : []) {
      if (!isObj(c) || typeof c.type !== "string" || typeof c.id !== "string") continue
      const key = catKey(url, c.type, c.id)
      if (seen.has(key)) continue
      seen.add(key)
      const extra = Array.isArray(c.extra) ? c.extra.filter(isObj) : null
      const names = extra ? strings(extra.map((e) => e.name)) : strings(c.extraSupported)
      const required = (extra ? strings(extra.filter((e) => e.isRequired === true).map((e) => e.name)) : strings(c.extraRequired)).filter((n) => n !== "skip")
      const cat: Cat = { key, url, type: c.type, id: c.id, name: text(c.name), addon }
      const home = meta && !names.includes("lastVideosIds") && !names.includes("calendarVideosIds")
      if (home && !required.length) out.board.push(cat)
      if (home && !required.includes("search")) out.legacy.push(cat)
      // the short form counts as required only what it also supports
      if (names.includes("search") && required.every((n) => n === "search" || (!extra && !names.includes(n)))) out.search.push(cat)
    }
  }
  return out
}

export type Placed = Cat & { number: number; hidden: boolean; title?: string }
const numberOf = (w: Weight) => (typeof w === "number" ? w : w[0])
const weight = (n: number, title?: string): Weight => (title === undefined ? n : [n, title])
/** Whether `saved` names each of 1..n once. */
const permutes = (saved: Weight[], n: number) => {
  const got = new Set(saved.map((w) => Math.abs(numberOf(w))).filter((x) => x >= 1 && x <= n))
  return saved.length === n && got.size === n
}
/** Board numbers saved when catalogs with a required extra still counted (stremio-core, `migrate_board_required_extra_catalogs`). */
function migrated(saved: Weight[], { board, legacy }: Lists): Weight[] {
  const unchanged = board.length === legacy.length && board.every((c, i) => c.key === legacy[i].key)
  if (unchanged || !saved.length || permutes(saved, board.length) || !permutes(saved, legacy.length)) return saved
  const out = saved.flatMap((w) => {
    const n = numberOf(w), at = board.findIndex((c) => c.key === legacy[Math.abs(n) - 1].key)
    return at < 0 ? [] : [weight(n < 0 ? -(at + 1) : at + 1, typeof w === "number" ? undefined : w[1])]
  })
  return out.length === board.length ? out : saved
}
/** A group in the order `saved` gives it; `unmatched` = saved entries that name nothing there is now. */
export function effective(l: Lists, group: Group, saved: Weight[] = []): { items: Placed[]; unmatched: Weight[] } {
  const items: (Placed & { at: number })[] = l[group].map((c, i) => ({ ...c, number: i + 1, at: i, hidden: false }))
  const unmatched: Weight[] = []
  ;(group === "board" ? migrated(saved, l) : saved).forEach((w, index) => {
    const n = numberOf(w), it = items[Math.abs(n) - 1]
    if (!it) return void unmatched.push(w)
    it.at = index
    it.hidden = n < 0
    if (typeof w !== "number") it.title = w[1]
  })
  return { items: items.sort((a, b) => a.at - b.at), unmatched }
}
const weigh = (items: Placed[]) => items.map((i) => weight(i.hidden ? -i.number : i.number, i.title))

/** `list` as `order` has it: hidden ones out, the rest in its order, and what it does not name after them as they were.
    Addon addresses are compared as addonUrl writes them. */
export function arranged<T>(list: T[], of: (x: T) => { url: string; type: string; id: string }, order: Placed[]): T[] {
  const norm = (url: string) => { try { return addonUrl(url) } catch { return url } }
  const at = new Map<string, { n: number; hidden: boolean }>()
  order.forEach((c, n) => { const k = catKey(norm(c.url), c.type, c.id); if (!at.has(k)) at.set(k, { n, hidden: c.hidden }) })
  return list
    .map((x) => { const c = of(x); return { x, at: at.get(catKey(norm(c.url), c.type, c.id)) } })
    .filter((y) => !y.at?.hidden)
    .sort((a, b) => (a.at?.n ?? order.length) - (b.at?.n ?? order.length))
    .map((y) => y.x)
}

/* ---------- stream filters ---------- */
export type Preset = { name: string; include: string[]; exclude: string[] }
export type Presets = Record<string, Obj>
/** {} where there are none. null: not understood. */
export function readPresets(v: unknown): Presets | null {
  if (v === null || v === undefined) return {}
  return isObj(v) && Object.values(v).every(isObj) ? (v as Presets) : null
}
const presetOf = (id: string, o: Obj): Preset => ({ name: typeof o.name === "string" ? o.name : id, include: strings(o.include), exclude: strings(o.exclude) })
export const presetList = (map: Presets) =>
  Object.keys(map).map((id) => ({ id, ...presetOf(id, map[id]) })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
/** "4k, 1080p" as typed. */
export const words = (typed: string) => [...new Set(typed.split(",").map((w) => w.trim()).filter(Boolean))]

/** What passes the filter, those with an earlier include word first; otherwise in the order given. */
export function filtered<T>(list: T[], stream: (x: T) => Stream, p: Preset): T[] {
  const low = (w: string[]) => w.map((x) => x.toLowerCase())
  const include = low(p.include), exclude = low(p.exclude)
  return list
    .flatMap((x) => {
      const s = stream(x)
      const all = [s.filename, s.bingeGroup, s.description ?? s.title, s.name].filter(Boolean).join(" ").toLowerCase()
      if (!all) return include.length || exclude.length ? [] : [{ x, rank: 0 }]
      if (exclude.some((w) => all.includes(w))) return []
      const rank = include.findIndex((w) => all.includes(w))
      return include.length && rank < 0 ? [] : [{ x, rank }]
    })
    .sort((a, b) => a.rank - b.rank)
    .map((y) => y.x)
}

/* ---------- changing the account ---------- */
export type BackupKind = "addons" | "catalogWeights" | "streamPresets"
export type Io = {
  /** The answer's `result`; throws when there is none. An error with `ended` = the sign-in is over. */
  call: (path: string, body: Obj) => Promise<unknown>
  /** Keeps `value` as it was on this device; throws when it cannot. */
  backup: (user: string, kind: BackupKind, value: unknown) => void
  now: () => number
}
const ended = (e: unknown) => (e as { ended?: boolean } | null)?.ended === true

async function read<T>(io: Io, path: string, body: Obj, parse: (v: unknown) => T | null): Promise<T> {
  let v: unknown
  try { v = await io.call(path, body) } catch (e) { throw new Refused(ended(e) ? "ended" : "read") }
  const out = parse(v)
  if (out === null) throw new Refused("read")
  return out
}
export const freshUser = (io: Io) => read(io, "getUser", { type: "GetUser" }, readUser)
export const freshAddons = (io: Io) => read(io, "addonCollectionGet", { type: "AddonCollectionGet", update: true }, readCollection)

async function write(io: Io, user: string, kind: BackupKind, was: unknown, path: string, body: Obj): Promise<void> {
  try { io.backup(user, kind, was) } catch { throw new Refused("backup") }
  let v: unknown
  try { v = await io.call(path, body) } catch (e) { throw new Refused(ended(e) ? "ended" : "unconfirmed") }
  if (!isObj(v) || v.success !== true) throw new Refused("unconfirmed")
}
const saveWeights = (io: Io, user: string, was: unknown, next: Obj) =>
  write(io, user, "catalogWeights", was, "premiumPrefs/saveCatalogWeights", { type: "SaveCatalogWeights", catalogWeights: next })

/** Moves or removes one of the account's addons, then keeps a saved catalog order pointing at the same catalogs. */
export async function changeAddons(io: Io, c: AddonChange): Promise<void> {
  const user = await freshUser(io)
  if (!user.canManage) throw new Refused("notAllowed")
  const entries = await freshAddons(io)
  const next = changedAddons(entries, c)
  // saved numbers are places in this list, so what they mean is settled before it changes
  let saved: Weights | null = null
  if (allowed(user, io.now()).order && user.weights !== null) {
    saved = readWeights(user.weights)
    if (!saved) throw new Refused("badOrder")
  }
  await write(io, user.id, "addons", entries, "addonCollectionSet", { type: "AddonCollectionSet", addons: next })
  if (!saved) return
  try { await renumber(io, saved, lists(entries)) } catch { throw new Refused("order") }
}

async function renumber(io: Io, saved: Weights, was: Lists): Promise<void> {
  const user = await freshUser(io)
  if (!same(user.weights, saved)) return // Stremio put it right itself
  const now = lists(await freshAddons(io))
  const next: Obj = { ...saved }
  for (const group of GROUPS) {
    if (!saved[group]?.length) continue
    const numbers = new Map(now[group].map((c, i) => [c.key, i + 1]))
    next[group] = weigh(effective(was, group, saved[group]).items.flatMap((i) => { const number = numbers.get(i.key); return number ? [{ ...i, number }] : [] }))
  }
  if (!same(next, saved)) await saveWeights(io, user.id, user.weights, next)
}

/** `hidden` = as the screen showed it. With `by` it changes places with `beside`, without it is hidden or shown. */
export type CatalogChange = { group: Group; key: string; hidden: boolean } & ({ by: -1 | 1; beside: string } | { by?: undefined })
export async function changeCatalog(io: Io, c: CatalogChange): Promise<void> {
  const l = lists(await freshAddons(io))
  const user = await freshUser(io)
  if (!user.canManage) throw new Refused("notAllowed")
  if (!allowed(user, io.now()).order) throw new Refused("changed")
  const saved = readWeights(user.weights)
  if (!saved) throw new Refused("badOrder")
  const { items, unmatched } = effective(l, c.group, saved[c.group])
  const at = items.findIndex((i) => i.key === c.key), it = items[at]
  if (!it || it.hidden !== c.hidden) throw new Refused("changed")
  if (c.by) {
    const other = items[at + c.by]
    if (!other || other.key !== c.beside) throw new Refused("changed")
    items[at] = other
    items[at + c.by] = it
  } else it.hidden = !it.hidden
  // Stremio's apps need all three: one that is not saved goes as it is by default
  const all: Obj = { ...Object.fromEntries(GROUPS.map((g) => [g, weigh(effective(l, g).items)])), ...saved }
  await saveWeights(io, user.id, user.weights, { ...all, [c.group]: [...weigh(items), ...unmatched] })
}

/** `was` = the filter as the screen showed it. */
export type PresetChange = { create: Preset } | { remove: string; was: Preset }
export async function changePreset(io: Io, c: PresetChange): Promise<void> {
  if ("create" in c) {
    if (!c.create.name.trim()) throw new Refused("noName")
    if (!c.create.include.length && !c.create.exclude.length) throw new Refused("noWords")
  }
  const user = await freshUser(io)
  if (!allowed(user, io.now()).filter) throw new Refused("changed")
  const map = readPresets(user.presets)
  if (!map) throw new Refused("badFilters")
  let next: Presets
  if ("create" in c) {
    const name = c.create.name.trim(), base = name.toLowerCase().split(" ").join("_")
    let id = base, n = Object.keys(map).length
    while (own(map, id)) id = `${base}_${n++}`
    next = { ...map, [id]: { name, include: c.create.include, exclude: c.create.exclude, selected: false } }
  } else {
    if (!own(map, c.remove) || !same(presetOf(c.remove, map[c.remove]), presetOf(c.remove, c.was))) throw new Refused("changed")
    next = { ...map }
    delete next[c.remove]
    if (!Object.keys(next).length) throw new Refused("lastFilter")
  }
  await write(io, user.id, "streamPresets", user.presets, "premiumPrefs/saveStreamPresets", { type: "SaveStreamPresets", streamPresets: next })
}

/* ---------- what this device keeps (never synced) ---------- */
export type Store = Pick<Storage, "getItem" | "setItem">
/** By user id: the rights, the order and filters as last read, and the filter that is on here. `who` = the sign-in's name for it. */
export type Kept = Rights & { who: string; weights: unknown; presets: unknown; active?: string }
const PREFS = "leen-stremio-prefs", BACKUP = "leen-stremio-backup"
const allKept = (store: Store): Record<string, Kept> => {
  const v: unknown = JSON.parse(store.getItem(PREFS) ?? "{}")
  return isObj(v) ? (v as Record<string, Kept>) : {}
}
export function keptFor(store: Store, who: string): (Kept & { id: string }) | undefined {
  const found = Object.entries(allKept(store)).find(([, k]) => k.who === who)
  return found && { ...found[1], id: found[0] }
}
export function keep(store: Store, who: string, u: User) {
  const all = allKept(store)
  // a filter that is gone is off for good: a later one of the same name does not come on by itself
  const map = readPresets(u.presets), was = all[u.id]?.active
  const active = was !== undefined && map && !own(map, was) ? undefined : was
  all[u.id] = { who, premiumExpire: u.premiumExpire, features: u.features, canManage: u.canManage, weights: u.weights, presets: u.presets, active }
  store.setItem(PREFS, JSON.stringify(all))
}
export function turnOn(store: Store, user: string, preset: string | undefined) {
  const all = allKept(store)
  if (!all[user]) throw new Error("Stremio: nothing is kept for this account")
  all[user].active = preset
  store.setItem(PREFS, JSON.stringify(all))
}
/** The filter to apply: the one turned on here, while the account still has it and the right to it. */
export function activeFilter(k: Kept, now: number): Preset | undefined {
  const map = readPresets(k.presets)
  return k.active !== undefined && allowed(k, now).filter && map && own(map, k.active) ? presetOf(k.active, map[k.active]) : undefined
}
/** The list as it was before a write; the last 3 of each kind. It holds addon addresses: never log or sync it. */
export function keepBackup(store: Store, user: string, kind: BackupKind, value: unknown, at: number) {
  const all: unknown = JSON.parse(store.getItem(BACKUP) ?? "[]")
  if (!Array.isArray(all)) throw new Error("not a list of copies")
  all.push({ user, at, kind, value })
  const over = new Set(all.filter((b: { kind?: string }) => b.kind === kind).slice(0, -3))
  store.setItem(BACKUP, JSON.stringify(all.filter((b) => !over.has(b))))
}
