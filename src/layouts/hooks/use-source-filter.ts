import { useMemo } from "react"
import { useCatalog } from "@/lib/catalog"
import { catsOf, onlySource, srcOfId } from "@/lib/merge-pure"
import { useSources } from "@/lib/sources"
import { useApp } from "@/lib/store"
import type { Kind, Source } from "@/lib/types"

/**
 * Source filter state for the pill bar. Returns {
 *  sources: { id, name, title (name, plus the type label when two sources share a name), label, color, count }[] (enabled sources, priority order, minus a Plex / Jellyfin that cannot be reached; count = titles/channels loaded),
 *  filter: string[] (picked source ids; [] = All), toggle(id), only(id) (that source alone), clear(), multi (more than one of those sources: show the filter)
 * }
 */
export function useSourceFilter() {
  const all = useSources()
  const stats = useCatalog((s) => s.sources)
  const down = useFailed()
  const list = useMemo(() => all.filter((s) => !unreachable(s, down)), [all, down])
  const setFilter = useApp((s) => s.setSourceFilter)
  const sources = useMemo(() => {
    // two sources with the same name (ignoring case) would be indistinguishable: append their type label ("Mohamed - Plex")
    const dup = new Map<string, number>()
    for (const s of list) dup.set(s.name.trim().toLowerCase(), (dup.get(s.name.trim().toLowerCase()) ?? 0) + 1)
    return list.map((s) => ({ id: s.id, name: s.name, title: (dup.get(s.name.trim().toLowerCase()) ?? 0) > 1 ? `${s.name} · ${s.label}` : s.name, label: s.label, type: s.type, color: s.color, count: stats[s.id]?.count ?? 0 }))
  }, [list, stats])
  const filter = useActiveFilter()
  const toggle = (id: string) => setFilter(filter.includes(id) ? filter.filter((x) => x !== id) : [...filter, id])
  return { sources, filter, toggle, only: (id: string) => setFilter([id]), clear: () => setFilter([]), multi: list.length > 1 }
}

/** The sources that failed to load, as one string so a selector stays stable while the catalog loads. */
const useFailed = () => useCatalog((c) => Object.keys(c.sources).filter((id) => c.sources[id].status === "error").join("\n"))
/** catalog.ts drops a Plex / Jellyfin that cannot be reached (no tiles): no picker offers it and a pick of it does not apply. */
const unreachable = (s: Source, failed: string) => (s.type === "plex" || s.type === "jellyfin") && failed.split("\n").includes(s.id)

/** Active filter ids ([] = All; a disabled, removed or unreachable source drops out, so a stale pick can never hide everything). Stable while nothing changes, so it is safe as a memo dep. */
export function useActiveFilter(): string[] {
  const picked = useApp((s) => s.sourceFilter)
  const sources = useApp((s) => s.sources)
  const down = useFailed()
  return useMemo(() => picked.filter((id) => sources.some((x) => x.id === id && x.enabled !== false && !unreachable(x, down))), [picked, sources, down])
}

/** Is this item (by its own source) visible under the filter? Used for favorites/history lists. */
export const inSource = (i: { id: string }, filter: string[]) => !filter.length || filter.includes(srcOfId(i.id))

/**
 * Catalog with the source filter applied: { items, byKind, groups } (same shapes as the catalog store).
 * With a filter, a deduped title shows as that source's own item (primary or alt). byId is NOT filtered (ids keep resolving).
 */
export function useCatalogView() {
  const items = useCatalog((s) => s.items)
  const byKind = useCatalog((s) => s.byKind)
  const groups = useCatalog((s) => s.groups)
  const filter = useActiveFilter()
  // no filter: the store's own arrays (same references, so memos keyed on them hold); a filter only depends on byKind + groups
  const filtered = useMemo(() => {
    if (!filter.length) return undefined
    const k = { live: onlySource(byKind.live, filter), movie: onlySource(byKind.movie, filter), series: onlySource(byKind.series, filter) }
    const g = (kind: Kind) => { const s = new Set(k[kind].flatMap(catsOf)); return groups[kind].filter((x) => s.has(x)) }
    return { items: [...k.live, ...k.movie, ...k.series], byKind: k, groups: { live: g("live"), movie: g("movie"), series: g("series") } }
  }, [filter, byKind, groups])
  const plain = useMemo(() => ({ items, byKind, groups }), [items, byKind, groups])
  return filtered ?? plain
}
