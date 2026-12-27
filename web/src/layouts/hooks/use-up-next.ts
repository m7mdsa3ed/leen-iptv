import { useEffect, useMemo, useState } from "react"
import { showEpisodes } from "@/lib/play-next"
import { nextUp, resumable } from "@/lib/progress-pure"
import { usePData } from "@/lib/store"
import type { Episode, Item } from "@/lib/types"

export type UpNext = { queue: Item[]; index: number; ep: Episode }

/** The episode a started show goes on with, for a stage that only has the show: looked up once the show has stayed on it for `rest` ms.
 *  null = still looking; undefined = not a started show, or its source has no episodes to give. */
export function useUpNext(item: Item | undefined, rest = 400): UpNext | null | undefined {
  const { progress } = usePData()
  const show = item?.kind === "series" && resumable(progress[item.id]) ? item : undefined
  const id = show?.id
  const [got, setGot] = useState<{ id: string; eps: Episode[] }>()
  useEffect(() => {
    if (!show) return
    let live = true
    const done = (eps: Episode[]) => { if (live) setGot({ id: show.id, eps }) }
    const timer = window.setTimeout(() => void showEpisodes(show).then(done, () => done([])), rest) // a failure is already in the log (play-next)
    return () => { live = false; clearTimeout(timer) }
  }, [id, rest]) // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    if (!id) return undefined
    if (got?.id !== id) return null
    const index = nextUp(got.eps, progress), ep = got.eps[index]
    return ep && { queue: got.eps.map((e) => e.item), index, ep }
  }, [id, got, progress])
}
