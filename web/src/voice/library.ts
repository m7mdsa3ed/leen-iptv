import { newest } from "@/layouts/home-data"
import { foldedName } from "@/lib/browse-pure"
import { useCatalog } from "@/lib/catalog"
import { logQuiet } from "@/lib/errlog"
import { fold } from "@/lib/i18n"
import { catsOf, findLock } from "@/lib/merge-pure"
import { findInCatalog, loadPerson, normalizeCfg, popularIn, titleMeta } from "@/lib/meta"
import { tmdbSearch } from "@/lib/meta/providers"
import { cleanTitle } from "@/lib/meta/title"
import type { Meta, PersonInfo } from "@/lib/meta/types"
import { emptyMeta } from "@/lib/meta/vault-pure"
import { resumable } from "@/lib/progress-pure"
import { sourceOf } from "@/lib/sources"
import { useApp } from "@/lib/store"
import type { Item, Kind } from "@/lib/types"
import { nowNext, programmesOf, type Programme } from "@/player/programme"
import type { Json } from "./live-pure"
import { distance, longest, wordsOf } from "./match-pure"
import type { Entry, OnNow } from "./store"

/* What the tools find (tv/crates/leen-app/src/voice/library.rs): titles and channels in the loaded catalog, and what the metadata
   providers know about them. Categories behind the profile's PIN are left out of everything. */

export type Want = "any" | Kind
export const wantOf = (s: string): Want => (s === "movie" || s === "series" ? s : s === "channel" ? "live" : "any")
const KINDS: Kind[] = ["live", "movie", "series"]

const catalog = () => useCatalog.getState()
const cfgs = () => normalizeCfg(useApp.getState().settings.meta)
const pdata = () => { const s = useApp.getState(); return s.profileId ? s.data[s.profileId] : undefined }
/** false for what is behind the profile's PIN. */
function allowed(i: Item) {
  const s = useApp.getState(), p = s.profiles.find((x) => x.id === s.profileId)
  return !p?.pin || !catsOf(i).some((c) => findLock(p.locked, i.kind, c))
}
const entries = (l: (Item | undefined)[]): Entry[] => l.filter((i): i is Item => !!i && allowed(i)).map((item) => ({ item }))

/* ---------- refs: the model names a result by a short ref ---------- */
const refs: Entry[] = []
export const clearRefs = () => { refs.length = 0 }
export const refOf = (e: Entry) => { let n = refs.findIndex((x) => x.item.id === e.item.id); if (n < 0) n = refs.push(e) - 1; return `r${n + 1}` }
export const byRef = (r: string): Entry | undefined => refs[Number(/^r(\d+)$/.exec(r.trim())?.[1]) - 1]

/** What the model reads about a title or channel. */
export function brief(e: Entry): Json {
  const i = e.item, p = pdata()?.progress[i.id], year = i.year ?? cleanTitle(i.name).year
  return {
    ref: refOf(e), title: i.name, kind: i.kind === "live" ? "channel" : i.kind,
    ...(year ? { year } : {}), ...(i.kind === "live" ? { number: i.num, group: i.group } : {}),
    ...(e.out ? { in_library: false } : { source: sourceOf(i)?.name }),
    ...(p && p.dur > 0 && p.pos > 0 ? (p.pos / p.dur > 0.95 && !p.next ? { watched: true } : { watched_percent: Math.round((p.pos / p.dur) * 100) }) : {}),
  }
}

/** A title no source has. */
const outside = (kind: "movie" | "series", title: string, year?: string, poster?: string): Entry => ({ out: true, item: { id: `outside|${kind}|${title}|${year ?? ""}`, kind, name: title, group: "", year, logo: poster } })
type Ref = { title: string; year?: string; alt?: string; poster?: string }
/** Each title as the catalog has it, or as one no source has; those the catalog has first. */
function have(kind: "movie" | "series", list: Ref[]): Entry[] {
  const { byKind } = catalog(), seen = new Set<string>()
  const all = list.map((r) => { const i = findInCatalog(byKind, kind, r.title, r.year, undefined, r.alt); return i ? { item: i } : outside(kind, r.title, r.year, r.poster) })
  const once = all.filter((e) => (e.out || allowed(e.item)) && !seen.has(e.item.id) && seen.add(e.item.id))
  return [...once.filter((e) => !e.out), ...once.filter((e) => e.out)]
}

/** The nearest matches first. A name spoken a little differently is tried by its longest word, then as a channel group, then under the names TMDB knows it by. */
export async function search(query: string, want: Want): Promise<Entry[]> {
  const q = fold(query.trim())
  if (!q) return []
  const { byKind, groups } = catalog()
  const kinds = want === "any" ? KINDS : [want]
  const near = (s: string) => {
    const words = wordsOf(s), hits: [number, number, Item][] = []
    for (const k of kinds) for (const i of byKind[k]) {
      const n = foldedName(i), d = distance(n, s, words)
      if (d >= 0 && allowed(i)) hits.push([d && fold(cleanTitle(i.name).title) === s ? 0 : d, n.length, i])
    }
    return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 60).map((h): Entry => ({ item: h[2] }))
  }
  let out = near(q)
  const word = longest(query)
  if (!out.length && word.length > 2 && word !== q) out = near(word)
  if (!out.length && (want === "live" || want === "any")) {
    const g = new Set(groups.live.filter((x) => distance(fold(x), q, wordsOf(query)) >= 0).slice(0, 2))
    out = entries(byKind.live.filter((i) => g.has(i.group)).slice(0, 40))
  }
  const tmdb = cfgs().find((c) => c.id === "tmdb" && c.enabled && c.key)
  if (!out.length && want !== "live" && tmdb) {
    for (const kind of want === "any" ? (["movie", "series"] as const) : [want]) {
      const found = await tmdbSearch(kind, query, tmdb).catch((e: unknown) => { logQuiet("Ask Leen search")(e); return [] })
      out.push(...have(kind, found.slice(0, 4)))
    }
    out.sort((a, b) => Number(!!a.out) - Number(!!b.out))
  }
  return out
}

/** All that is known about a title: the providers, then its own source. */
export async function about(e: Entry): Promise<Meta> {
  const m = e.item.kind === "live" ? emptyMeta() : await titleMeta(e.item, cfgs()).catch((err: unknown) => { logQuiet("Ask Leen title details")(err); return emptyMeta() })
  const i = e.item
  return { ...m, title: m.title ?? i.name, year: m.year ?? i.year, plot: m.plot ?? i.plot, poster: m.poster ?? i.logo, genres: m.genres.length ? m.genres : i.genres ?? [], runtime: m.runtime ?? i.dur }
}

export async function like(e: Entry): Promise<Entry[]> {
  return e.item.kind === "live" ? [] : have(e.item.kind, (await about(e)).similar.slice(0, 20))
}

/** Popular titles of a genre: the catalog's own genres when it carries them, else a provider's. null = nobody knows the genre. */
export async function genre(kind: "movie" | "series", name: string): Promise<Entry[] | null> {
  const q = fold(name.trim())
  const own = entries(catalog().byKind[kind].filter((i) => i.genres?.some((g) => fold(g) === q)))
  if (own.length) return own.sort((a, b) => Number(b.item.rating ?? 0) - Number(a.item.rating ?? 0))
  const list = await popularIn(kind, name.trim(), cfgs())
  return list && have(kind, list.slice(0, 20))
}

export async function person(name: string): Promise<{ info: PersonInfo; titles: Entry[] } | null> {
  const info = await loadPerson({ name }, cfgs())
  if (!info) return null
  const of = (kind: "movie" | "series") => have(kind, info.credits.filter((c) => c.kind === kind).slice(0, 8))
  const all = [...of("movie"), ...of("series")]
  return { info, titles: [...all.filter((e) => !e.out), ...all.filter((e) => e.out)] }
}

/** The person's own lists. */
export function mine(row: string): Entry[] {
  const d = pdata(), { byId, byKind } = catalog()
  if (row === "favorites") return entries((d?.favs ?? []).map((id) => byId.get(id)))
  if (row === "recent_channels") return entries((d?.recents ?? []).map((id) => byId.get(id)).filter((i) => i?.kind === "live"))
  if (row === "recently_added") return entries(newest([byKind.movie, byKind.series], 18))
  return entries(Object.entries(d?.progress ?? {}).filter(([, p]) => resumable(p)).sort((a, b) => b[1].t - a[1].t).map(([id]) => byId.get(id)))
}

const guide = (i: Item): Promise<Programme[]> => programmesOf(i).catch((e: unknown) => { logQuiet("Ask Leen guide", "network")(e); return [] })
/** Channels with what is on now and next. */
export const onNow = (list: Entry[]): Promise<OnNow[]> => Promise.all(list.map(async (e) => { const { current, next } = nowNext(await guide(e.item), Date.now()); return { ...e, now: current, next } }))

/** Programmes called `query`, on the channels named or grouped like `channels`, else on the person's favorite and recent ones: sources give a guide one channel at a time. */
export async function programmes(query: string, channels: string): Promise<{ e: Entry; p: Programme }[]> {
  const words = wordsOf(query)
  const from = channels ? await search(channels, "live") : [...mine("favorites").filter((e) => e.item.kind === "live"), ...mine("recent_channels")]
  const list = [...new Map(from.map((e) => [e.item.id, e])).values()].slice(0, 24)
  const out: { e: Entry; p: Programme }[] = []
  for (let k = 0; k < list.length; k += 4) { // a few at a time: panels limit how often they answer
    const got = await Promise.all(list.slice(k, k + 4).map(async (e) => ({ e, rows: await guide(e.item) })))
    for (const { e, rows } of got) for (const p of rows) if (p.end > Date.now() && words.every((w) => fold(`${p.title} ${p.plot ?? ""}`).includes(w))) out.push({ e, p })
  }
  return out.sort((a, b) => a.p.start - b.p.start)
}
