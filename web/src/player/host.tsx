import { useEffect, useLayoutEffect, useState } from "react"
import { create } from "zustand"
import { opensFull } from "@/lib/hero"
import { useRoute } from "@/lib/nav"
import type { Item } from "@/lib/types"
import Player from "./player"
import { elsewhere, ResumeSource, type Session } from "./resume-source"
import type { P } from "./use-player"

type Q = { queue: Item[]; index: number }
type Host = {
  s: (Session & { key: number }) | null // the running playback session (one Player instance per key)
  cur: Q | null // what that Player is on now (it can zap / change episode)
  paused: boolean // the player shows a still frame (paused, no sheet over it): the screen saver may take the screen
}
export const usePlayerHost = create<Host>(() => ({ s: null, cur: null, paused: false }))
/** The controls of the player on screen, for Ask Leen (voice/tools.ts); null while nothing plays. Its latest render, so read it when you use it. */
export const playerApi: { cur: P | null } = { cur: null }
let n = 0

/** Stop playback for good (leaving the player, stop key, sleep timer, last episode ended). */
export const closePlayer = () => usePlayerHost.setState({ s: null, cur: null, paused: false })

/** The `player` route: starts a session in the host; leaving the route stops it. */
export function PlayerRoute({ queue, index, start, quiet }: Q & { start?: boolean; quiet?: boolean }) {
  const [asked] = useState(() => { const session: Session = { queue, index, start }; return { session, ask: quiet ? undefined : elsewhere(session) } }) // quiet: asked for in words (Ask Leen)
  const [play, setPlay] = useState(asked.ask ? undefined : asked.session)
  useEffect(() => {
    if (!play) return
    usePlayerHost.setState({ s: { ...play, key: ++n }, cur: { queue: play.queue, index: play.index }, paused: false })
    return closePlayer
  }, [play])
  return play || !asked.ask ? null : <ResumeSource session={asked.session} ask={asked.ask} onPlay={setPlay} />
}

/** What was pressed opens into the player. */
function OpensFull() {
  useLayoutEffect(opensFull, [])
  return null
}

/** Rendered once beside the page stack: the full-screen player while the `player` route is on top. A page opened over it
 *  (Details, a person) stops playback. */
export function PlayerHost() {
  const s = usePlayerHost((x) => x.s)
  const full = useRoute((r) => r.stack[r.stack.length - 1]?.name === "player")
  useEffect(() => { if (s && !full) closePlayer() }, [s, full])
  if (!s || !full) return null
  return <div className="fixed inset-0"><OpensFull /><Player key={s.key} queue={s.queue} index={s.index} start={s.start} stream={s.stream} /></div>
}
