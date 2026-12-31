// One Stremio source: its addons as one, and its account. A port of tv/crates/leen-stremio (source.rs, client.rs, api.rs).
// No '@/' imports: how a request travels comes in as `env`, so `node scripts/stremio.check.ts` drives it with a mock.
// An addon's address can hold its owner's keys (they are part of the path), and so can the account's: neither is in
// any error this file throws, which names the addon instead.
import type { Episode, Item, Source, Watch } from "../types.ts"
import {
  episodeId, episodesOf, has, isObj, isOut, itemId, itemOf, keyOf, kindOf, nothingLeft, readManifest, readMeta, readStream, readSub,
  required, resourceUrl, sift, sortStreams, splitKey, takes, torrentLink, usable, watchOrder,
  type Caps, type Catalog, type Found, type Left, type Manifest, type Meta, type Obj, type Stream, type Sub,
} from "./core-pure.ts"
import { activeFilter, allowed, arranged, effective, filtered, lists, readCollection, readUser, readWeights, type Entry, type Io, type Kept, type Placed, type User } from "./account-pure.ts"
import { EVERY, left, markTitle, markVideos, newEntry, played, readTitle, readWatched, Watching, type Playing, type Title } from "./library-pure.ts"

export type Env = {
  /** How a browser reaches `url`: as it is, or through the app's proxy (http from an https page). */
  via: (url: string) => string
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  /** Stand-ins for Stremio's account API and sign-in service (tests). */
  api?: string
  link?: string
  now?: () => number
  /** What this device keeps of the account's rights, catalog order and stream filters; `keep` saves what was just read (null: it could not be). */
  prefs?: { load: (who: string) => (Kept & { id: string }) | undefined; keep: (who: string, user: User | null) => void }
}
type Addon = { url: string; manifest: Manifest }
export type Account = { authKey: string; email: string; addons: string[] }

const API = "https://api.strem.io"
const LINK = "https://link.stremio.com"
const LIBRARY = "libraryItem"
const NO_SESSION = 1 // signed out, or never was one
const NOT_YET = 101 // also what a code says until it is approved
/** Pages of a catalog (addons send 50 or 100 titles in each). */
const PAGES = 4
/** Titles of the account asked for one by one because no catalog page has them. */
const WANTED = 60
const FEW = 6
const PER_LANGUAGE = 4
const FRESH = 1800_000

export class StremioError extends Error {
  /** Stremio does not know the account's key any more. */
  ended: boolean
  constructor(msg: string, ended = false) { super(msg); this.name = "StremioError"; this.ended = ended }
}

/** `run` on every one of `items`, a few at a time; the answers in the list's order. */
async function each<T, R>(items: T[], run: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = []
  for (let i = 0; i < items.length; i += FEW) out.push(...(await Promise.allSettled(items.slice(i, i + FEW).map(run))))
  return out
}

/** A request whose errors name `who`, never the address. null = 404, how static addons say they do not have it. */
async function json(env: Env, url: string, who: string, body?: unknown, ms = 20000): Promise<unknown> {
  const c = new AbortController()
  const timer = setTimeout(() => c.abort(), ms)
  try {
    const r = await env.fetch(env.via(url), { signal: c.signal, ...(body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) })
    if (r.status === 404) return null
    if (!r.ok) throw new StremioError(`${who}: HTTP ${r.status}`)
    return await r.json()
  } catch (e) {
    if (e instanceof StremioError) throw e
    throw new StremioError(`${who}: ${c.signal.aborted ? "no answer in time" : e instanceof SyntaxError ? "not a Stremio addon" : "no connection"}`)
  } finally {
    clearTimeout(timer)
  }
}
const hostOf = (url: string) => { try { return new URL(url).host } catch { return "the addon" } }

/** The addon at `url` (from addonUrl), once it is sure that it can be used. */
export async function loadAddon(env: Env, url: string): Promise<Addon> {
  const host = hostOf(url)
  const manifest = readManifest(await json(env, url, host))
  if (!manifest) throw new StremioError(`${host}: not a Stremio addon`)
  return { url, manifest }
}
export async function checkAddon(env: Env, url: string): Promise<string> {
  const a = await loadAddon(env, url)
  if (a.manifest.configurationRequired) throw new StremioError(`${a.manifest.name}: has to be set up on its page first`)
  return a.manifest.name
}

/* ---------- the account ---------- */
async function answer<T>(p: Promise<unknown>): Promise<{ result?: T; code?: number; message?: string }> {
  const a = await p
  if (!isObj(a)) throw new StremioError("Stremio: no answer")
  return isObj(a.error) ? { code: Number(a.error.code) || 0, message: String(a.error.message ?? "") } : { result: a.result as T }
}
async function call<T>(env: Env, authKey: string, method: string, body: Obj): Promise<T> {
  // the key goes in the body, never in the address
  const a = await answer<T>(json(env, `${env.api ?? API}/api/${method}`, "Stremio", { ...body, authKey }))
  if (a.code === NO_SESSION) throw new StremioError("Stremio: the sign-in has ended", true)
  if (a.message !== undefined) throw new StremioError(`Stremio says: ${a.message}`)
  return a.result as T
}

/** A code to approve from a phone or computer that is signed in to Stremio. */
export type Link = { code: string; link: string }
export async function newLink(env: Env): Promise<Link> {
  const a = await answer<Link>(json(env, `${env.link ?? LINK}/api/v2/create?type=Create`, "Stremio"))
  const l = a.result
  // it is shown to be opened
  if (!l?.code || !(l.link.startsWith("https://") || (env.link && l.link.startsWith(env.link)))) throw new StremioError("Stremio: no sign-in code")
  return l
}
/** The key of the account that approved it. null: nobody yet, or the code is too old (Stremio says the same). */
export async function approved(env: Env, link: Link): Promise<string | null> {
  const code = link.code.replace(/[^a-z0-9]/gi, "")
  const a = await answer<{ authKey: string }>(json(env, `${env.link ?? LINK}/api/v2/read?type=Read&code=${code}`, "Stremio"))
  if (a.code === NOT_YET) return null
  if (a.message !== undefined) throw new StremioError(`Stremio says: ${a.message}`)
  return a.result?.authKey ?? null
}
/** How account-pure.ts reaches the account. */
export const accountCall = (env: Env, authKey: string): Io["call"] => (path, body) => call(env, authKey, path, body)

export async function signIn(env: Env, authKey: string): Promise<Account> {
  const user = await call<{ _id: string; email?: string }>(env, authKey, "getUser", { type: "GetUser" })
  return { authKey, email: user.email || user._id, addons: [] }
}

export type Report = { type: "start" | "progress" | "stop"; pos: number; dur: number; paused?: boolean } // ms
export type Detail = { meta: Meta; episodes: Episode[]; watches: Watch[] }

export class Stremio {
  source: Source
  env: Env
  addons: Addon[] = []
  /** The account's addons as they were read now (to be saved on the source). */
  accountAddons: string[]
  /** The account's collection as read now: what a saved catalog order counts in. */
  private collection: Entry[] = []
  /** Stremio does not know the key any more. */
  ended = false
  private titles = new Map<string, Title>()
  private loadedAll = false
  private metas = new Map<string, { at: number; meta: Meta }>()
  private queue: Promise<unknown> = Promise.resolve() // one change of the library at a time: each reads the entry it then writes
  private watching: Watching | null = null

  constructor(source: Source, env: Env) {
    this.source = source
    this.env = env
    this.accountAddons = source.login?.addons ?? []
  }

  private now() { return this.env.now?.() ?? Date.now() }
  get signedIn() { return !!this.source.login && !this.ended }

  private async api<T>(method: string, body: Obj): Promise<T> {
    try { return await call<T>(this.env, this.source.login!.authKey, method, body) } catch (e) {
      if (e instanceof StremioError && e.ended) this.ended = true
      throw e
    }
  }

  /** Reads every addon's manifest: one that does not answer is left out; with none at all it throws. */
  async connect(): Promise<string[]> {
    const failed: string[] = []
    if (this.source.login) {
      const who = this.source.login.email, prefs = this.env.prefs
      // the rights, order and filters as they are now; while Stremio does not say, the ones kept stand
      const user = prefs && this.api("getUser", { type: "GetUser" }).then(readUser, () => null).then((u) => prefs.keep(who, u))
      try {
        const c = await this.api<{ addons?: { transportUrl?: string }[] }>("addonCollectionGet", { type: "AddonCollectionGet", update: true })
        if (!Array.isArray(c?.addons)) throw new StremioError("Stremio: no list of addons")
        this.collection = readCollection(c) ?? []
        this.accountAddons = usable(c.addons.flatMap((a) => (typeof a.transportUrl === "string" ? [a.transportUrl] : [])))
      } catch (e) {
        // as they were last; with none at all there is nothing to go on with
        if (!this.accountAddons.length && !this.source.addons?.length) throw e
        failed.push((e as Error).message)
      }
      await user
    }
    const urls = [...new Set([...this.accountAddons, ...(this.source.addons ?? [])])]
    const got = await each(urls, (u) => loadAddon(this.env, u))
    this.addons = got.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
    failed.push(...got.flatMap((r) => (r.status === "rejected" ? [(r.reason as Error).message] : [])))
    if (!this.addons.length) throw new StremioError(failed[0] ?? "Stremio: there are no addons")
    return failed
  }

  /* ---------- the library ---------- */
  private take(entries: Obj[]) {
    for (const t of entries.map(readTitle)) if (t && (this.titles.get(t.id)?.changed ?? -1) <= t.changed) this.titles.set(t.id, t)
  }
  private async entries(ids?: string[]): Promise<Obj[]> {
    const v = await this.api<unknown[]>("datastoreGet", { collection: LIBRARY, ids: ids ?? [], all: !ids })
    return (Array.isArray(v) ? v : []).filter(isObj)
  }
  /** All of it the first time, then what changed. */
  async refresh() {
    if (!this.signedIn) return
    if (!this.loadedAll) { this.take(await this.entries()); this.loadedAll = true; return }
    const changes = await this.api<[string, number][]>("datastoreMeta", { collection: LIBRARY })
    // Stremio compares these by the second
    const ids = changes.filter(([id, at]) => Math.floor((this.titles.get(id)?.changed ?? -1000) / 1000) < Math.floor(at / 1000)).map(([id]) => id)
    if (ids.length) this.take(await this.entries(ids))
  }
  private mine(is: (t: Title) => boolean): Title[] {
    return [...this.titles.values()].filter(is).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
  }
  /** Whether any addon has something about a title of the account: some are of addons it had once. */
  private known(t: { type: string; id: string }) {
    return this.addons.some((a) => has(a.manifest, "meta", t.type, t.id) || has(a.manifest, "stream", t.type, t.id))
  }

  /** Where the account says titles were left, for the app's own progress (only newer ones replace it). */
  watches(): Watch[] {
    const out: Watch[] = []
    for (const t of this.mine((t) => t.offset > 0 || t.times > 0)) {
      if (kindOf(t.type) === "movie") out.push(this.filmWatch(t))
      else if (t.video && t.offset > 1 && t.duration > 0) {
        const series = itemId(this.source.id, t.type, t.id)
        out.push({ id: episodeId(this.source.id, t.type, t.video), pos: t.offset / 1000, dur: t.duration / 1000, t: t.at, series })
      }
    }
    return out
  }

  private filmWatch(t: Title): Watch {
    const dur = t.duration / 1000 || 1
    return { id: itemId(this.source.id, t.type, t.id), pos: t.offset > 1 ? t.offset / 1000 : dur, dur, t: t.at }
  }

  /* ---------- catalogs and titles ---------- */
  private catalogs(): { addon: Addon; cat: Catalog }[] {
    return this.addons.flatMap((addon) => addon.manifest.catalogs.filter((c) => required(c, "")).map((cat) => ({ addon, cat })))
  }
  private kept() {
    return this.signedIn ? this.env.prefs?.load(this.source.login!.email) : undefined
  }
  /** The account's order of the Home or search catalogs; undefined where none is saved or it has no right to one. */
  private order(group: "board" | "search"): Placed[] | undefined {
    const kept = this.kept()
    if (!kept || !allowed(kept, this.now()).order) return
    const saved = readWeights(kept.weights)?.[group]
    return saved?.length ? effective(lists(this.collection), group, saved).items : undefined
  }
  private async page(addon: Addon, cat: Catalog, extra: [string, string][]) {
    const a = await json(this.env, resourceUrl(addon.url, "catalog", cat.type, cat.id, extra), addon.manifest.name)
    const metas = isObj(a) && Array.isArray(a.metas) ? a.metas.flatMap((m) => readMeta(m) ?? []) : []
    return { metas, more: !isObj(a) || a.hasMore !== false }
  }
  private async titlesOf(addon: Addon, cat: Catalog, extra: [string, string][], pages: number): Promise<Meta[]> {
    const base = [...(required(cat, extra[0]?.[0] ?? "") ?? []), ...extra]
    const out = new Map<string, Meta>()
    let skip = 0 // by what came, not by the documented 100: Cinemeta sends 50
    for (let p = 0; p < pages; p++) {
      let got
      try { got = await this.page(addon, cat, p ? [...base, ["skip", String(skip)]] : base) } catch (e) {
        if (!p) throw e
        break // what came before it is still worth showing
      }
      skip += got.metas.length
      const before = out.size
      for (const m of got.metas) out.set(keyOf(m.type, m.id), m)
      if (out.size === before || !got.more || !takes(cat, "skip")) break
    }
    return [...out.values()]
  }

  /**
   * The list the app merges: the account's library first (a "Library" category), then every catalog, each title once
   * with all the catalogs it is in. `wanted` (ids of this source in the profile: favorites, history) and what goes on
   * in the account are kept too, unlisted where no catalog has them, so their rows and pages open.
   */
  async items(wanted: string[], step: (done: number, total: number) => void): Promise<Item[]> {
    const src = this.source.id, out = new Map<string, Item>()
    try { await this.refresh() } catch (e) { if (!this.ended) throw e }
    const all = this.catalogs(), order = this.order("board")
    const cats = order ? arranged(all, ({ addon, cat }) => ({ url: addon.url, type: cat.type, id: cat.id }), order) : all
    const rank = new Map<string, number>() // `kind|category` -> its catalog's place
    const called = (x: { addon: Addon; cat: Catalog }) => x.cat.name ?? x.addon.manifest.name
    const group = (x: { addon: Addon; cat: Catalog }) =>
      all.some((y) => y !== x && kindOf(y.cat.type) === kindOf(x.cat.type) && called(y) === called(x) && y.addon !== x.addon) ? `${called(x)} · ${x.addon.manifest.name}` : called(x)
    let done = 0
    const got = await each(cats, async (x) => {
      const metas = await this.titlesOf(x.addon, x.cat, [], PAGES)
      step(++done, cats.length)
      return metas
    })
    const add = (i: Item, cat: string) => {
      const had = out.get(i.id)
      if (!had) out.set(i.id, i)
      else if (!(had.cats ??= [had.group]).includes(cat)) had.cats.push(cat)
    }
    const bare = (t: Title, unlisted: boolean): Item | null => {
      const m = readMeta({ id: t.id, type: t.type, name: t.name, poster: t.poster })
      const i = m && itemOf(src, m, "Library")
      if (!i) return null
      // Cinemeta's pictures come from one place, a title's backdrop beside its poster
      const back = t.poster?.match(/^(.*?:\/\/images\.metahub\.space)\/poster\/[^/]+\/(.*)$/)
      if (back) i.backdrop = `${back[1]}/background/medium/${back[2]}`
      if (unlisted) i.unlisted = true
      return i
    }
    for (const t of this.mine((t) => t.kept && t.type !== "other" && this.known(t))) { const i = bare(t, false); if (i) add(i, "Library") }
    cats.forEach((x, n) => {
      const r = got[n]
      if (r.status !== "fulfilled") return
      for (const m of r.value) {
        const i = itemOf(src, m, group(x))
        if (!i) continue
        add(i, i.group)
        if (order && !rank.has(`${i.kind}|${i.group}`)) rank.set(`${i.kind}|${i.group}`, n)
      }
    })
    for (const t of this.mine((t) => t.goingOn && this.known(t)).slice(0, WANTED)) {
      const i = bare(t, true)
      if (i && !out.has(i.id)) out.set(i.id, i)
    }
    const missing = wanted.flatMap((id) => {
      const [s, kind, key] = id.split("|"), at = key ? splitKey(key) : null
      return s === src && kind !== "ep" && at && !out.has(id) ? [at] : []
    }).slice(0, WANTED)
    for (const r of await each(missing, async ([type, id]) => itemOf(src, await this.meta(type, id), "Library"))) {
      if (r.status === "fulfilled" && r.value) out.set(r.value.id, { ...r.value, unlisted: true })
    }
    if (order) for (const i of out.values()) {
      const at = (i.cats ?? [i.group]).map((c) => rank.get(`${i.kind}|${c}`) ?? -1)
      if (at.some((n) => n >= 0)) i.catAt = at
    }
    if (!out.size) {
      const why = got.find((r) => r.status === "rejected")
      if (why) throw why.reason
    }
    return [...out.values()]
  }

  /** Every catalog that searches, in the addons' order, each title once. */
  async search(q: string): Promise<Item[]> {
    const all = this.addons.flatMap((addon) => addon.manifest.catalogs.filter((c) => takes(c, "search") && required(c, "search")).map((cat) => ({ addon, cat })))
    const order = this.order("search")
    const ask = order ? arranged(all, ({ addon, cat }) => ({ url: addon.url, type: cat.type, id: cat.id }), order) : all
    if (!q.trim() || !ask.length) return []
    const got = await each(ask, ({ addon, cat }) => this.titlesOf(addon, cat, [["search", q.trim()]], 1))
    const out = new Map<string, Item>()
    for (const r of got) if (r.status === "fulfilled") for (const m of r.value) {
      const i = itemOf(this.source.id, m, "Search")
      if (i && !out.has(i.id)) out.set(i.id, i)
    }
    return [...out.values()]
  }

  /** All there is to say about a title, from the first addon that knows it. */
  async meta(type: string, id: string): Promise<Meta> {
    const key = keyOf(type, id), kept = this.metas.get(key)
    if (kept && this.now() - kept.at < FRESH) return kept.meta
    let failed: unknown
    for (const a of this.addons) {
      if (!has(a.manifest, "meta", type, id)) continue
      try {
        const r = await json(this.env, resourceUrl(a.url, "meta", type, id), a.manifest.name)
        const meta = isObj(r) ? readMeta(r.meta) : null
        if (!meta) continue
        this.metas.set(key, { at: this.now(), meta })
        return meta
      } catch (e) { failed = e }
    }
    throw failed ?? new StremioError("None of your addons has its details")
  }

  /** A title's page: its details, a show's episodes, and what the account knows was watched of it. */
  async detail(item: Item): Promise<Detail> {
    const [type, id] = splitKey(item.sid ?? "") ?? ["", ""]
    const meta = await this.meta(type, id)
    const episodes = item.kind === "series" ? episodesOf(this.source.id, meta, new Date(this.now()).toISOString().slice(0, 10)) : []
    const watches: Watch[] = []
    if (this.signedIn) {
      // it may have gone on elsewhere since the library was read
      try { this.take(await this.entries([id])) } catch { /* what is known is shown all the same */ }
      const t = this.titles.get(id)
      if (t && item.kind === "movie" && (t.offset > 0 || t.times > 0)) watches.push(this.filmWatch(t))
      if (t && episodes.length) {
        const w = await readWatched(t.watched, watchOrder(meta.videos))
        const series = itemId(this.source.id, type, id)
        for (const e of episodes) {
          if (t.offset > 0 && t.video === e.id) {
            if (t.offset > 1 && t.duration > 0) watches.push({ id: e.item.id, pos: t.offset / 1000, dur: t.duration / 1000, t: t.at, series })
          } else if (w?.seen[w.ids.indexOf(e.id)]) watches.push({ id: e.item.id, pos: e.item.dur ?? 1, dur: e.item.dur ?? 1, t: t.at })
        }
      }
    }
    return { meta, episodes, watches }
  }

  /* ---------- streams and subtitles ---------- */
  /** The type and id streams and subtitles are asked by, and the streams its details already hold. */
  private async video(item: Item): Promise<{ type: string; id: string; own: Stream[] }> {
    const [type, raw] = splitKey(item.sid ?? "") ?? ["", ""]
    const show = item.series ? splitKey(item.series.split("|")[2] ?? "") : null
    const [ofType, of] = show ?? [type, raw]
    let id = raw, own: Stream[] = []
    // an IMDb id is its own video's (or its episodes'), so nothing has to be asked first
    if (item.kind !== "live" && !of.startsWith("tt") && this.addons.some((a) => has(a.manifest, "meta", ofType, of))) {
      try {
        const m = await this.meta(ofType, of)
        if (!show) id = m.defaultVideoId ?? id
        own = m.videos.find((v) => v.id === id)?.streams ?? []
      } catch { /* asked by its own id */ }
    }
    return { type, id, own }
  }

  /** Every addon's streams for it, those this browser would have trouble with last. */
  async streams(item: Item, caps: Caps): Promise<{ list: Found[]; left: Left }> {
    const { type, id, own } = await this.video(item)
    const out = nothingLeft()
    const server = this.source.torrentServer
    const kept = this.kept(), filter = kept && activeFilter(kept, this.now())
    // the account's filter goes over each addon's answer, before the app's own order
    const pass = (found: Found[]) => {
      if (!filter) return found
      const got = filtered(found, (f) => f.stream, filter)
      out.filtered += found.length - got.length
      return got
    }
    if (own.length) return { list: sortStreams(pass(sift(own, 0, this.source.name, out, server)), caps), left: out }
    const ask = this.addons.map((a, n) => ({ a, n })).filter(({ a }) => has(a.manifest, "stream", type, id))
    if (!ask.length) throw new StremioError("None of your addons has streams for it")
    const got = await each(ask, async ({ a }) => {
      const r = await json(this.env, resourceUrl(a.url, "stream", type, id), a.manifest.name, undefined, 30000)
      return isObj(r) && Array.isArray(r.streams) ? r.streams.flatMap((s) => readStream(s) ?? []) : []
    })
    const list = got.flatMap((r, i) => {
      if (r.status === "fulfilled") return pass(sift(r.value, ask[i].n, ask[i].a.manifest.name, out, server))
      out.silent.push(ask[i].a.manifest.name)
      return []
    })
    if (out.silent.length === ask.length) throw (got[0] as PromiseRejectedResult).reason
    return { list: sortStreams(list, caps), left: out }
  }

  /** A torrent of several episodes whose addon does not name the file has the server find it (torrent.rs, `find_episode`).
      The server is asked directly (the app's proxy cannot reach it) and answers this page only when run with NO_CORS=1. */
  async ready(item: Item, f: Found): Promise<Found> {
    const server = this.source.torrentServer, t = f.torrent
    if (!server || !t || t.file !== undefined || !item.series) return f
    const { type, id } = await this.video(item)
    const show = splitKey(item.series.split("|")[2] ?? "")
    const v = show ? (await this.meta(show[0], show[1]).catch(() => undefined))?.videos.find((x) => x.id === id) : undefined
    const episode = v?.episode ?? v?.number
    const body: Obj = {
      torrent: { infoHash: t.hash },
      guessFileIdx: type && v?.season !== undefined && episode !== undefined ? { season: v.season, episode } : {},
      ...(t.sources.length ? { peerSearch: { sources: t.sources, min: 40, max: 200 } } : {}),
    }
    const no = "The torrent server would not say which file is this episode. Run it with NO_CORS=1, or pick another stream."
    const r = await json({ ...this.env, via: (u) => u }, `${server}/${t.hash}/create`, "Torrent server", body, 60000).catch(() => { throw new StremioError(no) })
    const file = isObj(r) ? r.guessedFileIdx : undefined
    if (typeof file !== "number" || file < 0) throw new StremioError("The torrent has no video file for this episode")
    const torrent = { ...t, file }
    return { ...f, torrent, url: torrentLink(torrent, server) }
  }

  /** The stream's own subtitles, then what the addons have for this very file. */
  async subtitles(item: Item, f: Found): Promise<(Sub & { from: string })[]> {
    const all = f.stream.subtitles.map((s) => ({ ...s, from: f.from }))
    const { type, id } = await this.video(item)
    const extra = ([["videoHash", f.stream.videoHash], ["videoSize", f.stream.videoSize?.toString()], ["filename", f.stream.filename]] as const)
      .flatMap(([k, v]): [string, string][] => (v ? [[k, v]] : []))
    const ask = this.addons.filter((a) => has(a.manifest, "subtitles", type, id))
    const got = await each(ask, async (a) => {
      const r = await json(this.env, resourceUrl(a.url, "subtitles", type, id, extra), a.manifest.name, undefined, 8000)
      return isObj(r) && Array.isArray(r.subtitles) ? r.subtitles.flatMap((s) => { const x = readSub(s); return x ? [{ ...x, from: a.manifest.name }] : [] }) : []
    })
    all.push(...got.flatMap((r) => (r.status === "fulfilled" ? r.value : [])))
    const per = new Map<string, number>()
    return all.filter((s) => {
      if (!/^https?:\/\//.test(s.url)) return false
      const n = (per.get(s.lang ?? "") ?? 0) + 1
      per.set(s.lang ?? "", n)
      return n <= PER_LANGUAGE
    })
  }

  /* ---------- writing back ---------- */
  private playing(item: Item): Playing | null {
    const own = splitKey(item.sid ?? "")
    if (!own) return null
    const show = item.series ? splitKey(item.series.split("|")[2] ?? "") : null
    const [type, id] = show ?? own
    return { type, id, video: own[1], name: show ? undefined : item.name }
  }
  /** Changes a title's entry, from how the account has it now. `make` gives one where it has none (null: nothing to change). */
  private edit(id: string, make: () => Promise<Obj | null>, change: (o: Obj) => unknown): Promise<void> {
    const run = async () => {
      const had = (await this.entries([id])).find((o) => o._id === id)
      const o = had ?? (await make())
      if (!o) return
      const was = JSON.stringify(o)
      await change(o)
      if (had && JSON.stringify(o) === was) return
      // the later change wins everywhere, also when this device's clock is slow
      const before = had && typeof had._mtime === "string" ? Date.parse(had._mtime) || 0 : 0
      o._mtime = new Date(Math.max(this.now(), before + 1)).toISOString()
      await this.api("datastorePut", { collection: LIBRARY, changes: [o] })
      this.take([o])
    }
    const done = this.queue.then(run)
    this.queue = done.catch(() => {})
    return done
  }

  /** What happens to what is playing: written at the start, on pause, every 3 minutes and on leaving. */
  async report(item: Item, e: Report) {
    const p = this.playing(item)
    if (!p || !this.signedIn || item.kind === "live") return
    const now = this.now()
    let w = this.watching
    if (e.type === "start") w = this.watching = new Watching(p.video, e.pos, now)
    else if (!w || w.video !== p.video) return
    else {
      if (e.pos > 0) w.moved(e.pos, now) // 0: the player could not tell any more
      if (e.type === "progress") {
        const stopped = !!e.paused && !w.paused
        w.paused = !!e.paused
        if (!stopped && now - w.written < EVERY) return
      }
    }
    const last = e.type === "stop"
    const spot = { video: p.video, pos: Math.round(w.pos), dur: Math.round(e.dur), played: Math.round(w.played) }
    const any = w.any, counted = w.played
    w.written = now // one that fails is tried again with the next, not every few seconds
    if (last) this.watching = null
    const details = () => this.meta(p.type, p.id).catch(() => undefined)
    const show = p.id === p.video ? undefined : await details()
    await this.edit(p.id, async () => newEntry(p, show ?? (await details()), now), async (o) => {
      await played(o, spot, show, now)
      if (last && any) left(o, show, now)
    })
    w.played -= counted
  }

  /** Marks films and episodes watched or not; a show's episodes are one change of its entry. No episodes = all that is out. */
  async markWatched(items: Item[], on: boolean) {
    if (!this.signedIn) return
    const titles = new Map<string, { p: Playing; videos: string[] }>()
    for (const i of items) {
      const p = this.playing(i)
      if (!p) continue
      const at = titles.get(p.id) ?? { p, videos: [] }
      titles.set(p.id, at)
      if (i.series) at.videos.push(p.video)
    }
    for (const { p, videos } of titles.values()) {
      const now = this.now(), show = kindOf(p.type) === "series"
      const m = show ? await this.meta(p.type, p.id) : await this.meta(p.type, p.id).catch(() => undefined)
      const make = async () => (on ? newEntry(p, m, now) : null)
      if (show && m?.videos.length) {
        const ids = videos.length ? videos : m.videos.filter((v) => isOut(v, now)).map((v) => v.id)
        let fits = true
        await this.edit(p.id, make, async (o) => { fits = await markVideos(o, ids, on, m, now) })
        if (!fits) throw new StremioError("Stremio's watched episodes do not fit the show's list, left as they are")
      } else await this.edit(p.id, make, (o) => markTitle(o, on, now))
    }
  }

  /** null: there is no library for it (signed out, or an episode). Answers from what is known. */
  inLibrary(item: Item): boolean | null {
    const at = splitKey(item.sid ?? "")
    return !this.signedIn || !at || item.series ? null : !!this.titles.get(at[1])?.kept
  }
  /** As in Stremio, taking a title out takes it out of its Continue watching too. */
  async setInLibrary(item: Item, on: boolean) {
    const p = this.playing(item)
    if (!p) return
    if (!this.signedIn) throw new StremioError("Stremio: sign in again to change your library", true)
    const m = on ? await this.meta(p.type, p.id).catch(() => undefined) : undefined
    await this.edit(p.id, async () => (on ? newEntry(p, m, this.now()) : null), (o) => { o.removed = !on; o.temp = false })
  }
}
