import { playerApi } from "@/player/host"
import { episodesOf } from "./new-episodes"
import { useRoute } from "./nav"
import { srcOfId } from "./merge-pure"
import { useApp } from "./store"
import { nextUp } from "./progress-pure"
import { logQuiet } from "./errlog"
import { explain } from "./net"
import { useNotify } from "./notify"
import { t } from "./i18n"
import { plexScrobble, plexUnscrobble } from "./plex"
import { jellyfinMarkPlayed, jellyfinMarkUnplayed } from "./jellyfin"
import { writeStremio } from "./stremio"
import type { Episode, Item, Source } from "./types"

const EPS_FRESH = 30 * 60_000, EPS_RETRY = 60_000, EPS_KEEP = 12
const known = new Map<string, { src: Source; until: number; eps: Promise<Episode[]> }>()
/** A show's episodes for a page that only has the show (Home's banner, "Play next episode"): asked once, kept half an hour (panels limit how often), a failure for a minute. */
export function showEpisodes(show: Item): Promise<Episode[]> {
  const { sources, settings } = useApp.getState()
  const src = sources.find((s) => s.id === srcOfId(show.id))
  if (!src) return Promise.resolve([])
  const had = known.get(show.id)
  if (had && had.src === src && Date.now() < had.until) return had.eps
  const e = { src, until: Date.now() + EPS_FRESH, eps: episodesOf(src, settings.proxy, show) }
  e.eps.catch((x) => { e.until = Date.now() + EPS_RETRY; logQuiet("Next episode of a show", "network")(x) })
  known.delete(show.id)
  known.set(show.id, e)
  if (known.size > EPS_KEEP) known.delete(known.keys().next().value!)
  return e.eps
}

/** Plays a queue from `index`: in the player on screen when there is one, else on a new page. */
export function startPlayer(queue: Item[], index: number, start?: boolean, quiet?: boolean) {
  if (playerApi.cur) playerApi.cur.playItem(queue[index], queue, start)
  else useRoute.getState().go("player", { queue, index, start: start || undefined, quiet: quiet || undefined })
}

/** Plays a show without opening its page: `pick` an episode, else where the viewer is. Returns what plays, or null when the source has no such episode; throws when it cannot be reached. */
export async function playShow(show: Item, pick?: { season?: number; episode?: number }, start?: boolean, quiet?: boolean): Promise<Episode | null> {
  const eps = await showEpisodes(show)
  const { data, profileId } = useApp.getState()
  const wanted = pick?.season != null || pick?.episode != null
  const i = wanted ? eps.findIndex((e) => (pick!.season == null || e.season === pick!.season) && (pick!.episode == null || e.num === pick!.episode)) : nextUp(eps, (profileId && data[profileId]?.progress) || {})
  if (!eps[i]) return null
  startPlayer(eps.map((e) => e.item), i, start, quiet)
  return eps[i]
}

/** Plays a show on from where it was left; when it cannot, its page opens and says what is there instead. */
export function playNext(show: Item) {
  const say = (body: string) => { useNotify.getState().push({ title: show.name, body }); useRoute.getState().go("detail", { id: show.id }) }
  playShow(show).then((e) => { if (!e) say(t("nav.menu.noEpisodes")) }, (e) => say(explain(e, show.name)))
}

/** Marks a movie or an episode watched or not, on its Plex / Jellyfin server or Stremio account too. */
export function markWatched(i: Item, seen: boolean) {
  const { sources, markSeen } = useApp.getState()
  markSeen([{ id: i.id, dur: i.dur }], seen)
  const src = sources.find((s) => s.id === srcOfId(i.id))
  if (!i.sid || !src) return
  if (src.type === "plex") (seen ? plexScrobble : plexUnscrobble)(src, i)
  else if (src.type === "jellyfin") (seen ? jellyfinMarkPlayed : jellyfinMarkUnplayed)(src, i)
  else if (src.type === "stremio") writeStremio(src, (x) => x.markWatched([i], seen))
}
