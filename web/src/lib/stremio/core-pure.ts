// Stremio addons: what they answer, how it maps onto Items and which streams a browser can play. A port of
// tv/crates/leen-stremio (wire.rs, client.rs, map.rs, streams.rs). Pure (no '@/' imports, no DOM): `node scripts/stremio.check.ts`.
import type { Episode, Item, Kind } from "../types.ts"
import type { Meta as AppMeta } from "../meta/types.ts"

export const CINEMETA = "https://v3-cinemeta.strem.io/manifest.json"
const MANIFEST = "/manifest.json"

/* ---------- reading: addons are written by many hands, so a field of the wrong type counts as missing ---------- */
export type Obj = Record<string, unknown>
export const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v)
const ENTITIES: [string, string][] = [["&apos;", "'"], ["&#39;", "'"], ["&quot;", "\""], ["&lt;", "<"], ["&gt;", ">"], ["&amp;", "&"]]
const plain = (s: string) => ENTITIES.reduce((t, [a, b]) => t.split(a).join(b), s.trim())
export const text = (v: unknown): string | undefined =>
  typeof v === "string" ? plain(v) || undefined : typeof v === "number" ? String(v) : undefined
const names = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v]).flatMap((x) => { const s = typeof x === "string" ? plain(x) : ""; return s && s !== "N/A" ? [s] : [] })
const list = <T>(v: unknown, one: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.flatMap((x) => { const r = one(x); return r === null ? [] : [r] }) : [])
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined)

export type Extra = { name: string; isRequired: boolean; options: string[] }
export type Catalog = { type: string; id: string; name?: string; extra: Extra[]; extraSupported: string[]; extraRequired: string[] }
type Resource = { name: string; types?: string[]; idPrefixes?: string[] }
export type Manifest = { name: string; types: string[]; idPrefixes: string[]; resources: Resource[]; catalogs: Catalog[]; configurationRequired: boolean }

const readExtra = (v: unknown): Extra | null => (isObj(v) && typeof v.name === "string" ? { name: v.name, isRequired: v.isRequired === true, options: names(v.options) } : null)
const readCatalog = (v: unknown): Catalog | null =>
  isObj(v) && typeof v.type === "string" && typeof v.id === "string"
    ? { type: v.type, id: v.id, name: text(v.name), extra: list(v.extra, readExtra), extraSupported: names(v.extraSupported ?? []), extraRequired: names(v.extraRequired ?? []) }
    : null
const readResource = (v: unknown): Resource | null =>
  typeof v === "string" ? { name: v }
    : isObj(v) && typeof v.name === "string" ? { name: v.name, types: Array.isArray(v.types) ? names(v.types) : undefined, idPrefixes: Array.isArray(v.idPrefixes) ? names(v.idPrefixes) : [] }
      : null

/** null: not an addon's manifest (a page, or a list of scripts with nothing to ask for). */
export function readManifest(v: unknown): Manifest | null {
  if (!isObj(v) || typeof v.name !== "string") return null
  const resources = list(v.resources, readResource)
  if (!resources.length) return null
  return { name: v.name, types: names(v.types ?? []), idPrefixes: names(v.idPrefixes ?? []), resources, catalogs: list(v.catalogs, readCatalog), configurationRequired: isObj(v.behaviorHints) && v.behaviorHints.configurationRequired === true }
}

/** Whether to ask this addon for `resource` of an id of this type. A resource named alone takes the manifest's types and prefixes. */
export const has = (m: Manifest, resource: string, type: string, id: string) =>
  m.resources.some((r) => {
    const types = r.types ?? m.types, prefixes = r.idPrefixes ?? m.idPrefixes
    return r.name === resource && types.includes(type) && (!prefixes.length || prefixes.some((p) => id.startsWith(p)))
  })

export const takes = (c: Catalog, extra: string) => c.extra.some((e) => e.name === extra) || c.extraSupported.includes(extra)
/** The extras a request must carry when it gives `given`, each with its first option. null: not a catalog to browse. */
export function required(c: Catalog, given: string): [string, string][] | null {
  const out: [string, string][] = []
  for (const name of [...c.extra.filter((e) => e.isRequired).map((e) => e.name), ...c.extraRequired]) {
    if (name === given || out.some(([n]) => n === name)) continue
    const option = c.extra.find((e) => e.name === name)?.options[0]
    if (option === undefined) return null
    out.push([name, option])
  }
  return out
}

export type Sub = { url: string; lang?: string; label?: string; file?: string }
export type Stream = { url?: string; infoHash?: string; name?: string; title?: string; description?: string; subtitles: Sub[]; bingeGroup?: string; infoSources: string[]; fileIdx?: number; headers: boolean; videoHash?: string; videoSize?: number; filename?: string }
export type Video = { id: string; title?: string; name?: string; season?: number; episode?: number; number?: number; released?: string; thumbnail?: string; overview?: string; streams: Stream[] }
export type Meta = {
  id: string; type: string; name?: string; poster?: string; posterShape?: string; background?: string; logo?: string; description?: string
  releaseInfo?: string; year?: string; released?: string; runtime?: string; imdbRating?: string; genres: string[]; cast: string[]; director: string[]; writer: string[]
  videos: Video[]; defaultVideoId?: string; hasScheduledVideos: boolean
}

export const readSub = (v: unknown): Sub | null => (isObj(v) && typeof v.url === "string" ? { url: v.url, lang: text(v.lang), label: text(v.label), file: text(v.subtitleFileName) } : null)
export function readStream(v: unknown): Stream | null {
  if (!isObj(v)) return null
  const h = isObj(v.behaviorHints) ? v.behaviorHints : {}
  const request = isObj(h.proxyHeaders) && isObj(h.proxyHeaders.request) ? h.proxyHeaders.request : {}
  return {
    url: text(v.url), infoHash: text(v.infoHash), fileIdx: num(v.fileIdx), infoSources: list(v.sources, (s) => text(s) ?? null), name: text(v.name), title: text(v.title), description: text(v.description), subtitles: list(v.subtitles, readSub),
    bingeGroup: text(h.bingeGroup), headers: Object.keys(request).length > 0, videoHash: text(h.videoHash), videoSize: num(h.videoSize), filename: text(h.filename),
  }
}
const readVideo = (v: unknown): Video | null => {
  if (!isObj(v) || typeof v.id !== "string") return null
  const n = v.number
  return {
    id: v.id, title: text(v.title), name: text(v.name), season: num(v.season), episode: num(v.episode),
    number: typeof n === "string" ? num(Number(n.trim() || NaN)) : num(n),
    released: text(v.released), thumbnail: text(v.thumbnail), overview: text(v.overview), streams: list(v.streams, readStream),
  }
}
export function readMeta(v: unknown): Meta | null {
  if (!isObj(v) || typeof v.id !== "string" || typeof v.type !== "string") return null
  const h = isObj(v.behaviorHints) ? v.behaviorHints : {}
  const links = list(v.links, (l) => (isObj(l) && typeof l.name === "string" && typeof l.category === "string" ? { name: l.name, category: l.category.toLowerCase() } : null))
  // the newer way to name genres and people stands in where the older fields are empty
  const or = (own: string[], ...is: string[]) => (own.length ? own : links.filter((l) => is.includes(l.category)).map((l) => l.name))
  const genres = names(v.genres ?? [])
  return {
    id: v.id, type: v.type, name: text(v.name), poster: text(v.poster), posterShape: text(v.posterShape), background: text(v.background), logo: text(v.logo), description: text(v.description),
    releaseInfo: text(v.releaseInfo), year: text(v.year), released: text(v.released), runtime: text(v.runtime), imdbRating: text(v.imdbRating),
    genres: or(genres.length ? genres : names(v.genre ?? []), "genre", "genres"), cast: or(names(v.cast ?? []), "cast", "actor", "actors"),
    director: or(names(v.director ?? []), "director", "directors"), writer: or(names(v.writer ?? []), "writer", "writers"),
    videos: list(v.videos, readVideo), defaultVideoId: text(h.defaultVideoId), hasScheduledVideos: h.hasScheduledVideos === true,
  }
}

/* ---------- addresses ---------- */
/** The manifest's address, from what a person pastes: that address, a `stremio://` link, the addon's page or its settings page. */
export function addonUrl(pasted: string): string {
  let s = pasted.trim()
  const at = s.indexOf("://")
  if (at >= 0) { if (s.slice(0, at).toLowerCase() === "stremio") s = `https://${s.slice(at + 3)}` }
  // "host:7000" is an address, "magnet:?xt=.." is not
  else if (/^[^:]*:\?/.test(s)) throw new Error("not an addon link")
  else s = `https://${s}`
  let u: URL
  try { u = new URL(s) } catch { throw new Error("not an addon link") }
  if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) throw new Error("not an addon link")
  u.hash = ""
  const path = u.pathname.replace(/\/+$/, "")
  if (!path.endsWith(MANIFEST)) u.pathname = `${path.replace(/\/configure$/, "")}${MANIFEST}`
  return u.href
}
/** The account's addons this app can ask. Left out: Stremio's own server on the same device and the two official ones that only name other services' pages. */
export function usable(urls: string[]): string[] {
  return urls.flatMap((url) => {
    try {
      const u = new URL(url)
      if (!/^https?:$/.test(u.protocol) || !u.pathname.endsWith(MANIFEST) || u.port === "11470" || u.hostname === "v3-channels.strem.io" || u.hostname === "watchhub.strem.io") return []
      return [addonUrl(url)]
    } catch { return [] }
  })
}
/** `/{resource}/{type}/{id}.json`, extras before the `.json`; an address with a query keeps it at the end. */
export function resourceUrl(manifestUrl: string, resource: string, type: string, id: string, extra: [string, string][] = []) {
  const base = manifestUrl.replace(MANIFEST, "")
  let path = `/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}`
  if (extra.length) path += `/${extra.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&")}`
  const q = base.indexOf("?")
  return q < 0 ? `${base}${path}.json` : `${base.slice(0, q)}${path}.json${base.slice(q)}`
}

/* ---------- items ---------- */
/** A title's key within its source, as the TV writes it: `{type}/{id}`. */
export const keyOf = (type: string, id: string) => `${type}/${id}`
export function splitKey(key: string): [string, string] | null {
  const n = key.indexOf("/")
  return n < 0 ? null : [key.slice(0, n), key.slice(n + 1)]
}
export const kindOf = (type: string): Kind => (type === "movie" ? "movie" : type === "tv" ? "live" : "series")
/** `<source>|<kind>|<type>/<id>`, the id favorites and history share with the TV. */
export const itemId = (source: string, type: string, id: string) => `${source}|${kindOf(type)}|${keyOf(type, id)}`
export const episodeId = (source: string, type: string, video: string) => `${source}|ep|${keyOf(type, video)}`
export const image = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined)
const yearOf = (m: Meta) => [m.releaseInfo, m.year, m.released].map((s) => s?.slice(0, 4)).find((s) => !!s && /^\d{4}$/.test(s))
/** "96 min", "1h 30min", "2h", "95": in seconds. */
export function runtime(s?: string): number | undefined {
  let min = 0, n = ""
  for (const c of s ?? "") {
    if (c >= "0" && c <= "9") n += c
    else if (c === "h" || c === "m") { min += Number(n || 0) * (c === "h" ? 60 : 1); n = "" }
  }
  min += Number(n || 0)
  return min > 0 && Number.isFinite(min) ? min * 60 : undefined
}

export function itemOf(source: string, m: Meta, group: string): Item | null {
  if (!m.name) return null
  const kind = kindOf(m.type), key = keyOf(m.type, m.id)
  const item: Item = { id: `${source}|${kind}|${key}`, kind, name: m.name, group, sid: key }
  const set = <K extends keyof Item>(k: K, v: Item[K] | undefined) => { if (v !== undefined) item[k] = v }
  set("logo", kind === "live" ? image(m.logo) ?? image(m.poster) : image(m.poster))
  set("backdrop", image(m.background))
  set("plot", m.description)
  set("year", yearOf(m))
  set("released", /^\d{4}-\d{2}-\d{2}/.test(m.released ?? "") ? m.released!.slice(0, 10) : undefined)
  set("rating", m.imdbRating)
  set("dur", runtime(m.runtime))
  if (m.genres.length) item.genres = m.genres
  if (/^tt\d+$/.test(m.id)) item.imdb = m.id
  return item
}

/** What a title's details say, as the app's metadata: the providers only fill its gaps. `info` gives them the exact title to look for. */
export function aboutOf(m: Meta): { info: Record<string, string | undefined>; meta: Partial<AppMeta> } {
  const imdb = /^tt\d+$/.test(m.id) ? m.id : undefined
  const people = (names: string[], role: string) => names.map((name) => ({ name, role }))
  return {
    info: { imdb_id: imdb, releasedate: m.released?.slice(0, 10) },
    meta: {
      title: m.name, year: yearOf(m), plot: m.description, genres: m.genres, runtime: runtime(m.runtime),
      ratings: m.imdbRating ? [{ source: "IMDb", value: m.imdbRating }] : [],
      poster: image(m.poster), backdrop: image(m.background), logo: image(m.logo),
      cast: m.cast.map((name) => ({ name })), directors: m.director,
      crew: [...people(m.director, "Director"), ...people(m.writer, "Writer")],
      ...(imdb ? { ids: { imdb } } : {}),
    },
  }
}

/* ---------- episodes ---------- */
export const releasedMs = (v: { released?: string }) => { const t = v.released ? Date.parse(v.released) : NaN; return Number.isNaN(t) ? undefined : t }
/** One without a date is out. */
export const isOut = (v: Video, now: number) => (releasedMs(v) ?? -Infinity) <= now
/** A show's episodes by season, the specials last; what airs after `today` ("YYYY-MM-DD") is left out. */
export function episodesOf(source: string, m: Meta, today: string): Episode[] {
  const show = itemId(source, m.type, m.id), name = m.name ?? ""
  const make = (video: string, season: number, num: number, title: string, v: { overview?: string; logo?: string; dur?: number }): Episode => ({
    id: video, season, num, title, dur: v.dur,
    item: {
      id: episodeId(source, m.type, video), kind: "movie", sid: keyOf(m.type, video), name: `${name} S${season}E${num}`, group: name, series: show,
      ...(v.logo ?? image(m.poster) ? { logo: v.logo ?? image(m.poster) } : {}), ...(v.overview ? { plot: v.overview } : {}), ...(v.dur ? { dur: v.dur } : {}),
    },
  })
  // one video, known by the title's own id
  if (!m.videos.length) return name ? [make(m.id, 1, 1, name, { overview: m.description, logo: image(m.background), dur: runtime(m.runtime) })] : []
  const aired = m.videos.filter((v) => { const day = v.released?.slice(0, 10); return v.streams.length > 0 || !day || day <= today })
  const out = aired.map((v, n) => {
    const num = v.episode ?? v.number ?? n + 1
    return make(v.id, v.season ?? 1, num, v.title ?? v.name ?? `Episode ${num}`, { overview: v.overview, logo: image(v.thumbnail) })
  })
  const last = (s: number) => (s === 0 ? Infinity : s)
  return out.sort((a, b) => last(a.season) - last(b.season) || a.num - b.num)
}

const once = (videos: Video[]) => { const seen = new Set<string>(); return videos.filter((v) => !seen.has(v.id) && !!seen.add(v.id)) }
const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0 }
const numbered = (v: Video) => v.season !== undefined && v.episode !== undefined
/** Every video's id in the order Stremio keeps the watched ones in: season (specials first), number, date. None sorts first. */
export function watchOrder(videos: Video[]): string[] {
  const key = (v: Video) => [numbered(v) ? 1 : 0, numbered(v) ? v.season! : 0, numbered(v) ? v.episode! : 0, releasedMs(v) === undefined ? 0 : 1, releasedMs(v) ?? 0]
  return once(videos).sort((a, b) => cmp(key(a), key(b))).map((v) => v.id)
}
/** The order Stremio goes on through them: by season and number, specials last; those without numbers after them, by date. */
export function showOrder(videos: Video[]): Video[] {
  const all = once(videos), series = all.some(numbered)
  const key = (v: Video) => {
    const t = releasedMs(v), date = numbered(v) || t === undefined ? undefined : series ? t : -t
    return [numbered(v) ? 0 : 1, numbered(v) ? v.season || 1e9 : 0, numbered(v) ? v.episode! : 0, date === undefined ? 1 : 0, date ?? 0]
  }
  return all.sort((a, b) => cmp(key(a), key(b)))
}

/* ---------- streams ---------- */
export type Found = { stream: Stream; url: string; addon: number; from: string; torrent?: Torrent }
/** What was left out of a title's streams: torrents, ones that need headers a browser cannot send, others, ones the stream filter drops, and addons that did not answer. */
export type Left = { torrents: number; headers: number; others: number; filtered: number; silent: string[] }
export const nothingLeft = (): Left => ({ torrents: 0, headers: 0, others: 0, filtered: 0, silent: [] })

/* Torrents play through a Stremio server the person runs, which serves each file as an ordinary http link
   (tv/crates/leen-stremio/src/torrent.rs). `file` undefined = the addon does not say which one plays. */
export type Torrent = { hash: string; file?: number; sources: string[] }
export function torrentOf(s: Stream): Torrent | undefined {
  const hash = s.infoHash?.trim().toLowerCase()
  if (!hash || !/^[0-9a-f]{40}$/.test(hash)) return
  // The server drops a source without its kind, and asks the DHT only if told to.
  const sources = s.infoSources.length ? [...new Set([`dht:${hash}`, ...s.infoSources.map((x) => (/^(tracker|dht):/.test(x) ? x : `tracker:${x}`))])] : []
  return { hash, file: s.fileIdx, sources }
}
/** How near a torrent is to starting (0..99), by Stremio's own measure (stremio-web, `getLoadingProgress`; the TV's `ready`), from the
    server's stats.json: 8 peers are a fifth, the first 0.8% of the file (2 to 8 MB) seven tenths, 1 MB/s the last tenth. */
export function torrentReady(s: { peers?: number; downloaded?: number; downloadSpeed?: number; streamLen?: number } | null): number {
  if (!s) return 0 // the server does not have the torrent yet
  const MB = 1024 * 1024
  const need = Math.min(8 * MB, Math.max(2 * MB, (s.streamLen ?? 0) * 0.008))
  const part = (of: number) => Math.min(1, Math.max(0, of || 0))
  return Math.floor(Math.min(99, part((s.peers ?? 0) / 8) * 20 + part((s.downloaded ?? 0) / need) * 70 + part((s.downloadSpeed ?? 0) / MB) * 10))
}
/** What a stream is known again by, safe to keep: never its link, which can hold a key. "" = nothing to go by. */
export function streamMark(f: Found): string {
  const m = { from: f.from, hash: f.torrent?.hash, file: f.stream.fileIdx, name: f.stream.filename, group: f.stream.bingeGroup }
  return m.hash || m.name || m.group ? JSON.stringify(m) : ""
}
/** The one of `list` that `mark` names (the TV's `same`): the very file, else the same torrent (a season's pack), the same file
    name, or the same release. */
export function markedStream(list: Found[], mark: string): Found | undefined {
  if (!mark) return
  const m = JSON.parse(mark) as { from: string; hash?: string; file?: number; name?: string; group?: string }
  const torrent = (f: Found) => !!m.hash && f.torrent?.hash === m.hash
  return list.find((f) => torrent(f) && f.stream.fileIdx === m.file) ?? list.find(torrent)
    ?? list.find((f) => !!m.name && f.from === m.from && f.stream.filename === m.name)
    ?? list.find((f) => !!m.group && f.from === m.from && f.stream.bingeGroup === m.group)
}
/** `{server}/{hash}/{file}`; -1 where the server is to take the largest. */
export function torrentLink(t: Torrent, server: string): string {
  const query = new URLSearchParams(t.sources.map((s) => ["tr", s])).toString()
  return `${server}/${t.hash}/${t.file ?? -1}${query ? `?${query}` : ""}`
}
/** A Stremio server's address, from what a person types. */
export function serverUrl(typed: string): string {
  const s = typed.trim()
  try {
    const u = new URL(s.includes("://") ? s : `http://${s}`) // "localhost:11470" would read as a scheme of its own
    if ((u.protocol === "http:" || u.protocol === "https:") && u.hostname && !u.search && !u.hash) return u.href.replace(/\/+$/, "")
  } catch { /* said below */ }
  throw new Error("That is not a torrent server's address")
}

/** A link that can be fetched from here: http(s), and not to this device, where addons expect Stremio's own server. Unless
    it is to the torrent server there is (`server`). */
export function reachable(url: string, server?: string): boolean {
  let u: URL
  try { u = new URL(url) } catch { return false }
  const here = !u.hostname || u.hostname === "localhost" || u.hostname === "[::1]" || /^127\./.test(u.hostname)
  const given = () => { try { return !!server && new URL(server).origin === u.origin } catch { return false } }
  return (u.protocol === "http:" || u.protocol === "https:") && (!here || given())
}
/** Keeps what can play, and counts the rest. A torrent plays through `server`. */
export function sift(streams: Stream[], addon: number, from: string, left: Left, server?: string): Found[] {
  const out: Found[] = []
  for (const s of streams) {
    const direct = s.url && reachable(s.url, server) ? s.url : undefined
    const torrent = direct ? undefined : torrentOf(s)
    if (direct) { if (s.headers) left.headers++; else out.push({ stream: s, url: direct, addon, from }) }
    else if (torrent && server) out.push({ stream: s, url: torrentLink(torrent, server), addon, from, torrent })
    else if (s.infoHash) left.torrents++
    else left.others++
  }
  return out
}

/** What this browser plays beyond H.264 / AAC in MP4. */
export type Caps = { hevc: boolean; av1: boolean; ac3: boolean; eac3: boolean; dts: boolean; mkv: boolean }
/** Everything a listing says of a stream. */
const allText = (s: Stream) => [s.name, s.title, s.description, s.filename].filter(Boolean).join("\n")
const split = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/* What a listing says a stream is made of (tv/crates/leen-stremio/src/streams.rs, `facts`). */
export type Facts = { quality: "4K" | "1080p" | "720p" | "480p" | ""; tags: string[]; cam: boolean; size: string; seeders?: number; site?: string; langs: string[] }
/** Torrent addons mark seeders, size and site with pictures. */
const SEEDERS = "\u{1F464}", SIZE = "\u{1F4BE}", SITE = "\u2699"
const COUNTRY_LANG: Record<string, string> = { GB: "EN", US: "EN", MX: "ES", BR: "PT", UA: "UK", IN: "HI", JP: "JA", KR: "KO", CN: "ZH", TW: "ZH", HK: "ZH", SA: "AR", AE: "AR", EG: "AR", SE: "SV", DK: "DA", GR: "EL", IL: "HE", IR: "FA", CZ: "CS", VN: "VI", RS: "SR" }
/** The languages addons mark with flags, each once. */
const flags = (text: string) => [...new Set((text.match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu) ?? []).map((f) => {
  const country = [...f].map((c) => String.fromCharCode(65 + c.codePointAt(0)! - 0x1f1e6)).join("")
  return COUNTRY_LANG[country] ?? country
}))]
/** The first "4.7 GB" (or "700MB"). */
const writtenSize = (text: string) => { const m = /(?<!\S)(\d+(?:\.\d+)?)\s*([GM]B)(?!\S)/.exec(text); return m ? `${m[1]} ${m[2]}` : "" }
export function facts(s: Stream): Facts {
  const text = allText(s), low = text.toLowerCase(), w = split(text)
  const has = (...is: string[]) => w.some((x) => is.includes(x))
  const begins = (p: string) => w.some((x) => x.startsWith(p))
  const pair = (a: string, b: string) => w.some((x, i) => x === a && w[i + 1] === b)
  const quality = has("2160p") ? "4K" : has("1080p", "1080i") ? "1080p" : has("720p") ? "720p" : has("480p", "360p") ? "480p" : has("4k", "uhd") ? "4K" : ""
  const tags: string[] = []
  if (has("dv", "dovi") || pair("dolby", "vision")) tags.push("Dolby Vision")
  if (has("hdr", "hdr10")) tags.push("HDR")
  // what names its source outright wins over "cam" and "web", which titles can hold
  const from = has("remux") ? "Remux" : has("bluray", "bdrip", "brrip") || pair("blu", "ray") ? "BluRay" : has("webrip") ? "WEBRip"
    : has("webdl") || pair("web", "dl") ? "WEB" : has("hdtv") ? "HDTV" : has("cam", "camrip", "hdcam", "telesync", "hdts", "telecine") ? "CAM" : has("web") ? "WEB" : ""
  if (from) tags.push(from)
  const video = has("av1") ? "AV1" : has("hevc", "x265", "h265") || pair("h", "265") ? "H.265" : has("avc", "x264", "h264") || pair("h", "264") ? "H.264" : ""
  if (video) tags.push(video)
  if (has("atmos")) tags.push("Atmos")
  const audio = begins("truehd") ? "TrueHD" : begins("dts") ? "DTS" : low.includes("dd+") || begins("ddp") || has("eac3") ? "DD+" : has("ac3", "dd", "dd5") ? "DD" : begins("aac") ? "AAC" : ""
  if (audio) tags.push(audio)
  // the speaker layout: not a part of another number, nor a size ("5.1 GB")
  const speakers = ["7.1", "5.1"].find((l) => new RegExp(`(?<!\\d)${l.replace(".", "\\.")}(?!\\d)(?!\\s*[gm]b)`).test(low))
  if (speakers) tags.push(speakers)
  const after = (mark: string) => { const i = text.indexOf(mark); return i < 0 ? undefined : text.slice(i + mark.length) }
  const seeders = /^\s*(\d+)/.exec(after(SEEDERS) ?? "")?.[1]
  const site = after(SITE)?.split("\n")[0].replace(PICTO, "").trim()
  return {
    quality, tags, cam: from === "CAM",
    size: writtenSize(after(SIZE) ?? "") || writtenSize(text) || (s.videoSize ? size(s.videoSize) : ""),
    ...(seeders === undefined ? {} : { seeders: Number(seeders) }), ...(site ? { site } : {}), langs: flags(text),
  }
}
/** The chips that narrow a list by what its streams are made of (tv/crates/leen/src/screens/streams.rs, `FILTERS`): a row each, holding
    kinds. A stream must have one of those picked in every kind. */
export const TAG_ROWS = [
  { name: "video", kinds: [["H.265", "H.264", "AV1"], ["HDR", "Dolby Vision"]] },
  { name: "audio", kinds: [["Atmos", "TrueHD", "DTS", "DD+", "DD", "AAC"], ["7.1", "5.1"]] },
] as const
/** Whether a stream's tags pass the chips picked. A pick no stream of the list has says nothing. */
export function passesTags(tags: readonly string[], list: readonly (readonly string[])[], picked: readonly string[]) {
  return TAG_ROWS.every((row) => row.kinds.every((kind: readonly string[]) => {
    const wanted = kind.filter((t) => picked.includes(t) && list.some((l) => l.includes(t)))
    return !wanted.length || wanted.some((t) => tags.includes(t))
  }))
}
const words = (f: Found) => allText(f.stream)
function troubles(f: Found, c: Caps) {
  const w = split(words(f)), any = (...is: string[]) => w.some((x) => is.includes(x)), begins = (p: string) => w.some((x) => x.startsWith(p))
  const heard = any("aac", "mp3")
  return [
    any("av1") && !c.av1,
    any("hevc", "x265", "h265") && !c.hevc,
    (begins("dts") || begins("truehd")) && !heard && !c.dts, // "TrueHD7", "DTSHD"
    any("ac3", "dd", "dd5") && !heard && !c.ac3,
    any("eac3", "ddp", "ddp5") && !heard && !c.eac3,
    (/\.mkv(\?|$)/.test(f.url.toLowerCase()) || any("mkv")) && !c.mkv,
  ].filter(Boolean).length
}
/** Direct links first, then torrents up to 1080p, then 4K ones, which a torrent rarely sends fast enough, then torrents nobody
    shares; camera recordings after everything. In each, what this browser would have trouble with last. Otherwise the addons'
    order stays. */
export function sortStreams(found: Found[], caps: Caps): Found[] {
  const rank = (f: Found) => {
    const x = facts(f.stream), t = !!f.torrent
    return [x.cam, t, t && x.seeders === 0, t && x.quality === "4K"].map(Number).concat(troubles(f, caps))
  }
  return found.map((f) => ({ f, r: rank(f) })).sort((a, b) => cmp(a.r, b.r)).map((x) => x.f)
}
export const hasTrouble = (f: Found, caps: Caps) => troubles(f, caps) > 0

// pictographs most fonts lack, which addons put before sizes and seeders
const PICTO = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu
const oneLine = (s: string) => s.replace(PICTO, "").split("\n").map((l) => l.split(/\s+/).filter(Boolean).join(" ")).filter(Boolean).join(" · ")
const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`)
/** How a stream reads in a list. */
export function shown(f: Found): { title: string; detail: string; from: string; quality: Facts["quality"]; tags: string[]; size: string; seeders?: number } {
  const s = f.stream, some = (t?: string) => (t ? oneLine(t) || undefined : undefined)
  const x = facts(s), raw = s.description ?? s.title, file = some(s.filename)
  let detail: (string | undefined)[]
  // a torrent listing: the file's name says it once; the rest is read into facts
  if (raw && [SEEDERS, SIZE, SITE].some((m) => raw.includes(m))) detail = [file ?? some(raw.split("\n")[0])]
  else {
    const about = some(raw)
    detail = about ? (file && !about.includes(file) ? [about, file] : [about]) : [file]
  }
  detail.push(x.site, x.langs.join(" "))
  return { title: some(s.name) ?? f.from, detail: detail.filter(Boolean).join(" · "), from: f.from, quality: x.quality, tags: x.tags, size: x.size, ...(x.seeders === undefined ? {} : { seeders: x.seeders }) }
}
