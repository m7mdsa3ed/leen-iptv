import { useDeferredValue, useEffect, useMemo, useState } from "react"
import { create } from "zustand"
import { askPin, useOpen } from "@/components/tv/ui"
import { rankItem } from "@/lib/browse-pure"
import { wanted } from "@/voice/match-pure"
import { useSearchHistory } from "@/lib/search-history"
import { addUnlisted } from "@/lib/catalog"
import { logQuiet } from "@/lib/errlog"
import { dedupeKey } from "@/lib/merge-pure"
import { useApp, useProfile } from "@/lib/store"
import { stremio } from "@/lib/stremio"
import type { Item } from "@/lib/types"
import { useActiveFilter, useCatalogView } from "./use-source-filter"

/**
 * Search state: the catalog's matches, then what Stremio addons answer that the catalog lacks. Returns {
 *  q, setQ (raw input), tooShort (under 2 letters or digits), results (<=300, best match first), live, movies, series (results by kind),
 *  searching (addons are still being asked), open(item, from?) (PIN-aware; live items zap within `from`)
 * }
 */
/** ponytail: the query lives outside the palette, so closing it to open a title and searching again shows the same results */
const useQ = create<{ q: string }>(() => ({ q: "" }))
const setQ = (q: string) => useQ.setState({ q })

/** What the addons of the Stremio sources in view find, a moment after typing stops. `searching`: they are still asked. */
function useAddonSearch(q: string): { found: Item[]; searching: boolean } {
  const sources = useApp((s) => s.sources)
  const filter = useActiveFilter()
  const ask = useMemo(() => sources.filter((s) => s.type === "stremio" && s.enabled !== false && (!filter.length || filter.includes(s.id))), [sources, filter])
  const [got, setGot] = useState<{ q: string; items: Item[] }>({ q: "", items: [] })
  const on = q.length >= 2 && ask.length > 0
  useEffect(() => {
    if (!on) return
    let live = true
    const timer = window.setTimeout(async () => {
      const found = await Promise.all(ask.map(async (src) => {
        try {
          const items = await (await stremio(src)).search(q)
          addUnlisted(src.id, items) // so that their pages open
          return items
        } catch (e) { logQuiet("Search the addons", "network")(e); return [] }
      }))
      if (live) setGot({ q, items: found.flat() })
    }, 500)
    return () => { live = false; window.clearTimeout(timer) }
  }, [q, ask, on])
  return { found: got.q === q ? got.items : NONE, searching: on && got.q !== q }
}
const NONE: Item[] = []

export function useSearch() {
  const { items } = useCatalogView()
  const open = useOpen()
  const profile = useProfile()
  const q = useQ((s) => s.q)
  const typed = useDeferredValue(q).trim()
  const want = useMemo(() => wanted(typed), [typed])
  const short = !want || want.q.length < 2
  const { found, searching } = useAddonSearch(typed)
  // best match first, the catalog's order within that
  const results = useMemo(() => {
    if (short) return []
    const out = items.flatMap((i) => { const r = rankItem(i, want); return r < 0 ? [] : [{ i, r }] })
    if (found.length) {
      // a title some source already lists is shown once
      const have = new Set(out.flatMap(({ i }) => [i, ...(i.alts ?? [])]).flatMap((i) => [i.id, dedupeKey(i) ?? i.id]))
      // an addon may answer by more than the name: those go last
      for (const i of found) if (!have.has(i.id) && !have.has(dedupeKey(i) ?? i.id)) { const r = rankItem(i, want); out.push({ i, r: r < 0 ? 5 : r }) }
    }
    return out.sort((a, b) => a.r - b.r).slice(0, 300).map((x) => x.i)
  }, [short, want, items, found])
  const live = useMemo(() => results.filter((i) => i.kind === "live"), [results])
  const movies = useMemo(() => results.filter((i) => i.kind === "movie"), [results])
  const series = useMemo(() => results.filter((i) => i.kind === "series"), [results])
  return {
    q, setQ, tooShort: short, results, live, movies, series, searching,
    open: async (i: Item, from?: Item[]) => {
      useSearchHistory.getState().add(q)
      // what only an addon's search found is in no category, so it cannot be told apart from a locked one: ask the PIN
      if (profile?.pin && found.includes(i) && profile.locked.some((l) => l.startsWith(`${i.kind}|`)) && !(await askPin(profile.pin))) return
      return open(i, from?.filter((x) => x.kind === "live"))
    },
  }
}
