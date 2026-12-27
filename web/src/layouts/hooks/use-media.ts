import { useEffect, useMemo } from "react"
import { loadLibraries, useLibs, type MediaItem } from "@/lib/music-photos"
import { useSources } from "@/lib/sources"
import { useActiveFilter } from "./use-source-filter"

/** The music and photo libraries of the sources shown. */
export function useMediaLibraries(): MediaItem[] {
  const sources = useSources()
  const by = useLibs((s) => s.by)
  const filter = useActiveFilter()
  const servers = useMemo(() => sources.filter((s) => (s.type === "plex" || s.type === "jellyfin") && s.server && s.token), [sources])
  useEffect(() => { servers.forEach(loadLibraries) }, [servers])
  return useMemo(() => servers.filter((s) => !filter.length || filter.includes(s.id)).flatMap((s) => by[s.id]?.libs ?? []), [servers, by, filter])
}
