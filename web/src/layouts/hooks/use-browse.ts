import { useCallback, useDeferredValue, useMemo, useState } from "react"
import { ALL, CONT, FAV, useContinue } from "@/components/tv/groups"
import { askPin, useOpen } from "@/components/tv/ui"
import { useLang, useT } from "@/lib/i18n"
import { matchMore, moreCount, rankItem, sortList } from "@/lib/browse-pure"
import { wanted } from "@/voice/match-pure"
import { useGenres } from "@/lib/meta"
import { useCatalog } from "@/lib/catalog"
import { useRoute } from "@/lib/nav"
import { catsOf, findLock } from "@/lib/merge-pure"
import { useApp, usePData, useProfile } from "@/lib/store"
import type { Item, Kind } from "@/lib/types"
import { pctOf, SORT0, sortIn, sortsFor, useStable, type Sort } from "./use-category"
import { useActiveFilter, useCatalogView, inSource } from "./use-source-filter"

const MAX_RAILS = 30
const RAIL_ITEMS = 20
const NO_LOCKS: string[] = []
const NO_ITEMS: Item[] = []
export { ALL, CONT, FAV }

/**
 * Movies / Series browse data.
 * Returns {
 *  status ("idle"|"loading"|"ready"|"error"), groups (category names), genres (TMDB genre names for the kind),
 *  g / setG (the picked pill: ALL | CONT | FAV | a category; a category that left the catalog reads as ALL), pick(pill) (the pill row's press: pseudo groups and categories
 *  filter in place (a locked one asks the PIN first), a genre opens its page), opensPage(pill) (true for genre pills), genrePills (genres that are not also a category),
 *  switching (the pill changed and the grid is still catching up: dim it), listKey (changes whenever the grid shows another list: scroll it back to the top),
 *  items (FAV list; [] for ALL),
 *  list (the grid: every title of the group, title-filtered by q and ordered by sort; ALL unfiltered keeps its rail sample),
 *  alpha ([{ ch, index, has }] side index: the whole alphabet of the app language + "#", index = first title of that letter in A-Z order (an empty letter: the next one), has = some title starts with it),
 *  cats / toggleCat / clearCats (categories picked for this kind, [] = All; shown in the filter panel), refined (a picked category, query or order is narrowing the list, so the flat grid replaces the rails), activeCount (picked sources + categories + extra filters (watch state / decade / rating / genre, store `moreFilter`), for the Filters button),
 *  q / setQ (title filter), sort / setSort + sorts ([Sort,label][] available), rails: [categoryName, Item[<=20]][] (<=30, only when g === ALL), rails, favorites (this kind's favorite Items),
 *  pct(item) progress %|undefined, isFav(item), isLocked(cat), canLock (profile has a PIN), toggleLock(cat) (PIN-aware, ignores ALL/FAV),
 *  open(item) (PIN-aware), openCategory(cat), openGenre(name), kindLabel (localised "Movies"|"Series"), page ("movies"|"series")
 * }
 */
export function useBrowse(kind: Exclude<Kind, "live">) {
  const t = useT()
  const status = useCatalog((s) => s.status)
  const byId = useCatalog((s) => s.byId)
  const { byKind, groups } = useCatalogView()
  const filter = useActiveFilter()
  const { favs, progress } = usePData()
  const p = useProfile()
  const toggleLockStore = useApp((s) => s.toggleLock)
  const open = useOpen()
  const go = useRoute((s) => s.go)
  const genres = useGenres(kind)
  const [g, setG] = useState(ALL)
  const [q, setQ] = useState("")
  const [sort0, setSort] = useState<Sort>(SORT0)
  const { lang } = useLang()
  const locked = p?.locked ?? NO_LOCKS
  const lockKey = (c: string) => findLock(locked, kind, c)
  const cats0 = groups[kind]
  const cur = g === ALL || g === CONT || g === FAV || cats0.includes(g) ? g : ALL // a picked category gone from the catalog (source filter, refresh) falls back to All
  // the pill lights at once; the grid of the new group renders behind it (interruptible), so a press never waits on a pass over a big catalog
  const dg = useDeferredValue(cur)
  const favorites = useMemo(() => favs.map((id) => byId.get(id)).filter((i): i is Item => !!i && i.kind === kind && inSource(i, filter)), [byId, kind, favs, filter]) // via byId: favorites of deduped (alt) items still show
  const cont = useContinue(kind)
  const inGroup = useMemo(() => (dg === CONT || dg === FAV || dg === ALL ? NO_ITEMS : byKind[kind].filter((i) => catsOf(i).includes(dg))), [dg, byKind, kind])
  const items = dg === CONT ? cont : dg === FAV ? favorites : inGroup
  const rails = useMemo(() => {
    if (dg !== ALL) return []
    const by = new Map<string, Item[]>()
    for (const i of byKind[kind]) for (const c of catsOf(i)) { const a = by.get(c); if (!a) by.set(c, [i]); else if (a.length < RAIL_ITEMS) a.push(i) }
    return groups[kind].slice(0, MAX_RAILS).map((c) => [c, by.get(c) || []] as const).filter(([, a]) => a.length)
  }, [dg, byKind, groups, kind])
  const cats = useApp((s) => s.catFilter[kind])
  const more = useApp((s) => s.moreFilter[kind])
  const nMore = moreCount(more)
  const setCatFilter = useApp((s) => s.setCatFilter)
  // every title the group can show: the source filter (useCatalogView) and the picked categories narrow it first
  const all = useMemo(() => {
    const base = dg === CONT ? cont : dg === FAV ? favorites : dg === ALL ? byKind[kind] : inGroup
    const want = new Set(cats)
    return cats.length || nMore ? base.filter((i) => (!cats.length || catsOf(i).some((c) => want.has(c))) && (!nMore || matchMore(i, more, progress))) : base
  }, [dg, cont, favorites, byKind, kind, inGroup, cats, more, nMore, progress])
  const sorts = useMemo(() => sortsFor(all, t), [all, t])
  const sort = sortIn(sorts, sort0)
  // the grid: untouched ALL keeps its curated rail-merged sample; a refinement widens to every title, then narrows/orders it
  // sort once per order (Continue watching stays most recently watched first); typing only filters the sorted list, on the deferred query.
  // The sort is stable, so filtering after it gives the same order as sorting the filtered list.
  const sorted = useMemo(() => (dg === CONT ? all : sortList(all, sort, lang)), [dg, all, sort, lang])
  const dq = useDeferredValue(q).trim()
  const want = useMemo(() => wanted(dq), [dq])
  // any refinement (picked categories, a query or a non-default order) drops the curated rails in favour of the flat grid
  const refined = cats.length > 0 || nMore > 0 || !!dq || sort0 !== "default" // the picked order, not the one shown: Recently added on a panel without dates still lists every title
  const sample = dg === ALL && !refined
  const list = useMemo(() => (sample ? [...new Set(rails.flatMap(([, a]) => a))] : want ? sorted.filter((i) => rankItem(i, want) >= 0) : sorted), [sample, rails, sorted, want])
  const favSet = useMemo(() => new Set(favs), [favs])
  const genrePills = useMemo(() => genres.filter((x) => !cats0.includes(x)), [genres, cats0])
  const pick = useStable(async (c: string) => {
    if (c === ALL || c === CONT || c === FAV) return setG(c)
    if (!cats0.includes(c)) return go("genre", { id: `${kind}|${c}` }) // a genre pill: TMDB discover page
    if (p?.pin && lockKey(c) && !(await askPin(p.pin))) return // a locked category opens in place too, once the PIN is right
    setG(c)
  })
  const toggleCat = useStable((c: string) => setCatFilter(kind, cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]))
  const toggleLock = useStable(async (c: string) => {
    if (c === CONT || c === FAV || c === ALL || !p?.pin || !groups[kind].includes(c)) return // only real categories lock: a genre pill would store a stray lock
    const k = lockKey(c)
    if (k && !(await askPin(p.pin))) return
    toggleLockStore(k ?? `${kind}|${c}`)
  })
  return {
    status, groups: cats0, genres, genrePills, g: cur, setG, pick, switching: cur !== dg,
    opensPage: useCallback((c: string) => c !== ALL && c !== CONT && c !== FAV && !cats0.includes(c), [cats0]),
    listKey: `${dg}|${cats.join(",")}|${sort}|${more.watch ?? ""}|${more.decade ?? ""}|${more.rating ?? ""}|${more.genre ?? ""}|${more.quality ?? ""}|${more.lang ?? ""}`,
    items, list, cats, toggleCat, clearCats: useCallback(() => setCatFilter(kind, []), [setCatFilter, kind]), refined, activeCount: filter.length + cats.length + nMore,
    q, setQ, sort, setSort,
    sorts, rails, favorites,
    pct: useCallback((i: Item) => pctOf(progress, i), [progress]),
    isFav: useCallback((i: Item) => favSet.has(i.id), [favSet]),
    isLocked: useCallback((c: string) => !!findLock(locked, kind, c), [locked, kind]),
    canLock: !!p?.pin,
    toggleLock,
    open: useStable((i: Item) => open(i)),
    openCategory: useCallback((c: string) => go("category", { id: `${kind}|${c}` }), [go, kind]),
    openGenre: useCallback((n: string) => go("genre", { id: `${kind}|${n}` }), [go, kind]),
    kindLabel: t(kind === "movie" ? "hooks.browse.movies" : "hooks.browse.series"), page: kind === "movie" ? "movies" : "series",
  }
}
