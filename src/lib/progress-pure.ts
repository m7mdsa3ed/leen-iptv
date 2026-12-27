// Pure: what counts as "in progress" for Continue watching (no alias imports, `node scripts/*.check.ts` can load it).
/** `next` = a show's entry whose last episode is finished but more episodes follow (set by the player), so the show stays in Continue watching. */
export type Pg = { pos: number; dur: number; t?: number; next?: 1 }

/** Started and not finished, or a show with episodes still to watch. */
export const resumable = (p: Pg | undefined): boolean => !!p && p.dur > 0 && (!!p.next || (p.pos > 30 && p.pos / p.dur < 0.95))

const seen = (p: Pg | undefined) => !!p && p.dur > 0 && p.pos / p.dur > 0.95

/** Where the viewer is in a show: the index of the episode played last, or of the one after it once that is finished (the TV app's `next_in_show`,
 *  tv/crates/leen-app/src/seasons.rs). Never one of the specials (season 0) when there are others. All finished: what was left out, else from the start. */
export function nextUp(eps: { season: number; item: { id: string } }[], progress: Record<string, Pg | undefined>): number {
  const main = eps.some((e) => e.season !== 0)
  const own = eps.map((e, i) => ({ i, p: progress[e.item.id] })).filter(({ i }) => !main || eps[i].season !== 0)
  if (!own.length) return 0
  const at = own.reduce((t, x) => Math.max(t, x.p?.t ?? 0), 0)
  if (!at) return own[0].i
  // a season marked at once is many at the same moment: the first left to watch, else on from the last
  const then = own.filter((x) => x.p?.t === at)
  const open = then.find((x) => !seen(x.p))
  if (open) return open.i
  const last = then[then.length - 1].i
  return (own.find((x) => x.i > last) ?? own.find((x) => !seen(x.p)) ?? own[0]).i
}
