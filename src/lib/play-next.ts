import { playerApi } from "@/player/host"
import { episodesOf } from "./new-episodes"
import { useRoute } from "./nav"
import { srcOfId } from "./merge-pure"
import { useApp } from "./store"
import { plexScrobble, plexUnscrobble } from "./plex"
import { jellyfinMarkPlayed, jellyfinMarkUnplayed } from "./jellyfin"
import type { Episode, Item } from "./types"

/** Where the viewer is in a show: the episode touched last, or the one after it once that is finished (the same rule as the title page). */
export function nextIndex(eps: Episode[], progress: Record<string, { pos: number; dur: number; t: number }>): number {
  let last = -1, at = 0
  eps.forEach((e, i) => { const t = progress[e.item.id]?.t ?? 0; if (t > at) { at = t; last = i } })
  if (last < 0) return 0
  const p = progress[eps[last].item.id]
  return Math.min(eps.length - 1, last + (p.pos / p.dur > 0.95 ? 1 : 0))
}

/** Plays a queue from `index`: in the player on screen when there is one, else on a new page. */
export function startPlayer(queue: Item[], index: number, start?: boolean) {
  if (playerApi.cur) playerApi.cur.playItem(queue[index], queue, start)
  else useRoute.getState().go("player", { queue, index, start: start || undefined })
}

/** Plays a show without opening its page: `pick` an episode, else where the viewer is. Returns what plays, or null when the source has no such episode; throws when it cannot be reached. */
export async function playShow(show: Item, pick?: { season?: number; episode?: number }, start?: boolean): Promise<Episode | null> {
  const { sources, settings, data, profileId } = useApp.getState()
  const src = sources.find((s) => s.id === srcOfId(show.id))
  if (!src) return null
  const eps = await episodesOf(src, settings.proxy, show)
  const wanted = pick?.season != null || pick?.episode != null
  const i = wanted ? eps.findIndex((e) => (pick!.season == null || e.season === pick!.season) && (pick!.episode == null || e.num === pick!.episode)) : nextIndex(eps, (profileId && data[profileId]?.progress) || {})
  if (!eps[i]) return null
  startPlayer(eps.map((e) => e.item), i, start)
  return eps[i]
}

/** Marks a movie or an episode watched or not, on its Plex / Jellyfin server too. */
export function markWatched(i: Item, seen: boolean) {
  const { sources, markSeen } = useApp.getState()
  markSeen([{ id: i.id, dur: i.dur }], seen)
  const src = sources.find((s) => s.id === srcOfId(i.id))
  if (!i.sid || !src) return
  if (src.type === "plex") (seen ? plexScrobble : plexUnscrobble)(src, i)
  else if (src.type === "jellyfin") (seen ? jellyfinMarkPlayed : jellyfinMarkUnplayed)(src, i)
}
