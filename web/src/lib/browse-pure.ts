import type { Item } from "./types"
import { langOf, versionTags } from "./merge-pure.ts"
import { yearOf } from "./meta/title.ts"
import { LOCALE, fold, type Lang } from "./i18n/pure.ts"
import { plain, rank, type Wanted } from "../voice/match-pure.ts"

/** The extra filters of the browse filter panel. Pure (node scripts/browse.check.ts). */

export type Watch = "new" | "started" | "done"
/** Extra browse filters (unset = any): watch state, decade (1990 = 1990-1999), minimum rating (out of 10), genre (its key), picture quality and the language a playlist names. */
export type More = { watch?: Watch; decade?: number; rating?: number; genre?: string; quality?: string; lang?: string }
type Prog = Record<string, { pos: number; dur: number } | undefined>

// a loose year in a name ("Dune 2021", "EN - Dune - 2021 4K"): a standalone 1920..next-year token with a letter before it ("2001: A Space Odyssey" and "1917" are titles, "Blade Runner 2049" is in the future)
// ponytail: heuristic; a title ending in a past year ("Movie 1984") reads as that year
const LOOSE = /(?:^|[\s\-|:.,_])((?:19[2-9]|20\d)\d)(?=$|[\s\-|:.,_])/g
const MAXY = new Date().getFullYear() + 1
function looseYear(name: string) {
  let y = 0
  for (const m of name.matchAll(LOOSE)) { const n = +m[1]; if (n <= MAXY && /\p{L}/u.test(name.slice(0, m.index))) y = n }
  return y
}
const years = new WeakMap<Item, number>() // a sort compares each item ~log n times: parse once
/** "2023-05-12", "2023-05-12T00:00:00Z" -> "2023-05-12"; anything else -> undefined. Used by the loaders for Item.released. */
export const day = (v: unknown) => String(v ?? "").match(/^(?:19|20)\d{2}-\d{2}-\d{2}/)?.[0]

/** Release year: the source's own, else the bracketed one in the name ("Title (2023)"), else a loose one ("Title 2023"); 0 = unknown. */
export function yearNum(i: Item) {
  let y = years.get(i)
  if (y === undefined) years.set(i, (y = parseInt(i.year ?? "", 10) || parseInt(yearOf(i.name) ?? "", 10) || looseYear(i.name)))
  return y
}
/* A title merged from several sources is filtered by what any copy knows: an IPTV panel often has no year, rating or genre
   where Plex, Jellyfin or a Stremio addon has them. */
const copies = (i: Item) => (i.alts ? [i, ...i.alts] : [i])
const decadeOf = (i: Item) => { let y = yearNum(i); if (!y) for (const a of i.alts ?? []) if ((y = yearNum(a))) break; return y > 1900 ? Math.floor(y / 10) * 10 : 0 }
export const ratingOf = (i: Item) => { for (const c of copies(i)) { const n = parseFloat(c.rating ?? ""); if (n > 0) return n } return 0 }
// sources name the same genre differently, and TV listings join two ("Sci-Fi & Fantasy")
const ALIAS: Record<string, [string, string]> = { "science fiction": ["sci fi", "Sci-Fi"] }
const genred = new WeakMap<Item, [string, string][]>()
/** [key, name] of each genre of a title. */
export function genresOf(i: Item): [string, string][] {
  let g = genred.get(i)
  if (g) return g
  const by = new Map<string, string>()
  for (const c of copies(i)) for (const raw of c.genres ?? []) for (const part of raw.split(/[&/,]/)) {
    const p = plain(part)
    if (!p) continue
    const [key, name] = ALIAS[p] ?? [p, part.trim()]
    if (!by.has(key)) by.set(key, name)
  }
  genred.set(i, (g = [...by]))
  return g
}
/** The genres that have titles, the most titles first. */
export function genreFacet(items: Item[]): [string, string][] {
  const by = new Map<string, { name: string; n: number }>()
  for (const i of items) for (const [key, name] of genresOf(i)) { const x = by.get(key); if (x) x.n++; else by.set(key, { name, n: 1 }) }
  return [...by].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([key, x]) => [key, x.name])
}
/** The picture qualities offered, best first. */
const QUALITIES = ["4K", "1080p", "720p", "HD", "SD", "Dolby Vision", "HDR"]
// cached per item: items are immutable once merged, and a pass over a big catalog reads them often
const tagged = new WeakMap<Item, { q: string[]; l: string[] }>()
function tagsOf(i: Item) {
  let t = tagged.get(i)
  if (!t) {
    const q = new Set<string>(), l = new Set<string>()
    for (const c of copies(i)) {
      for (const x of versionTags(c)) if (QUALITIES.includes(x)) q.add(x)
      const lang = langOf(c.srcName ?? c.name)
      if (lang) l.add(lang)
    }
    tagged.set(i, (t = { q: [...q], l: [...l] }))
  }
  return t
}
/** The qualities that have titles. */
export const qualitiesOf = (items: Item[]) => { const there = new Set(items.flatMap((i) => tagsOf(i).q)); return QUALITIES.filter((q) => there.has(q)) }
/** The languages that have titles, A to Z. */
export const languagesOf = (items: Item[]) => [...new Set(items.flatMap((i) => tagsOf(i).l))].sort()
/** A series' progress entry is its last played episode, so a series is only ever "new" or "started". */
export const watchOf = (i: Item, p?: { pos: number; dur: number }): Watch =>
  !p || !(p.pos > 0) ? "new" : i.kind !== "series" && p.pos / p.dur > 0.95 ? "done" : "started"
/** Watched or started on any of its sources counts. */
const watchedOf = (i: Item, prog: Prog): Watch => {
  const all = copies(i).map((c) => watchOf(i, prog[c.id]))
  return all.includes("done") ? "done" : all.includes("started") ? "started" : "new"
}
export const moreCount = (f: More) => (f.watch ? 1 : 0) + (f.decade ? 1 : 0) + (f.rating ? 1 : 0) + (f.genre ? 1 : 0) + (f.quality ? 1 : 0) + (f.lang ? 1 : 0)
export const matchMore = (i: Item, f: More, prog: Prog) =>
  (!f.watch || watchedOf(i, prog) === f.watch) && (!f.decade || decadeOf(i) === f.decade) && (!f.rating || ratingOf(i) >= f.rating) &&
  (!f.genre || genresOf(i).some(([key]) => key === f.genre)) &&
  (!f.quality || tagsOf(i).q.includes(f.quality)) && (!f.lang || tagsOf(i).l.includes(f.lang))
/** Decades that have titles, newest first. */
export const decadesOf = (items: Item[]) => [...new Set(items.map(decadeOf).filter(Boolean))].sort((a, b) => b - a)
export const RATINGS = [5, 6, 7, 8]
// sort key: the release date, else the year alone ("2023" sorts after every dated 2023 title), "" = unknown (last)
const relKey = (i: Item) => i.released ?? (yearNum(i) ? String(yearNum(i)) : "")
/** Most recently added to the source first (a merged title counts its newest copy); titles with no date last. */
const added = new WeakMap<Item, number>() // items are immutable once merged (a rebuild makes new objects), so per-object caches stay true
const addedOf = (i: Item) => {
  let n = added.get(i)
  if (n === undefined) added.set(i, (n = (i.alts ?? []).reduce((m, a) => Math.max(m, a.added ?? 0), i.added ?? 0)))
  return n
}
export const byAdded = (a: Item, b: Item) => addedOf(b) - addedOf(a)
/** Newest release first: by release date, else year; titles with neither last. */
export const byRelease = (a: Item, b: Item) => { const x = relKey(a), y = relKey(b); return x === y ? 0 : x < y ? 1 : -1 }
const folded = new WeakMap<Item, string>()
/** fold(i.name), computed once per item: title filters run it over the whole catalog on every keystroke. */
export function foldedName(i: Item) {
  let n = folded.get(i)
  if (n === undefined) folded.set(i, (n = fold(i.name)))
  return n
}
const plains = new WeakMap<Item, [string, string]>() // plain name, and without its spaces
const spaced = (name: string): [string, string] => { const p = plain(name); return [p, p.replaceAll(" ", "")] }
/** How well a title answers what was typed (match-pure `rank`; -1 = not at all): by its name, or by the source's own where a match renamed it. */
export function rankItem(i: Item, w: Wanted): number {
  let n = plains.get(i)
  if (!n) plains.set(i, (n = spaced(i.name)))
  const r = rank(n[0], n[1], w, yearNum(i))
  if (!i.srcName || r === 0) return r
  const own = rank(...spaced(i.srcName), w, yearNum(i))
  return own >= 0 && (r < 0 || own < r) ? own : r
}
const names = new Map<Lang, (a: Item, b: Item) => number>()
/** A-Z title compare for the app language. One Collator per language: localeCompare with options builds a new one per call (~40x slower on big catalogs). */
export function byName(lang: Lang) {
  let f = names.get(lang)
  if (!f) { const c = new Intl.Collator(LOCALE[lang], { numeric: true, sensitivity: "base" }).compare; names.set(lang, (f = (a, b) => c(a.name, b.name))) }
  return f
}
export type Sort = "default" | "az" | "rating" | "year" | "added"
const byRating = (a: Item, b: Item) => ratingOf(b) - ratingOf(a)
/** The list in this order (a new array; "default" = the list itself). Stable, so filtering the result keeps the same order as sorting the filtered list. */
export const sortList = (l: Item[], sort: Sort, lang: Lang) =>
  sort === "az" ? [...l].sort(byName(lang)) : sort === "rating" ? [...l].sort(byRating) : sort === "year" ? [...l].sort(byRelease) : sort === "added" ? [...l].sort(byAdded) : l
