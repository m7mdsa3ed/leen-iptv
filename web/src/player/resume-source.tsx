import { useEffect, useState } from "react"
import { Pill } from "@/components/gtv"
import { useCatalog } from "@/lib/catalog"
import { logError } from "@/lib/errlog"
import { useT } from "@/lib/i18n"
import { versionTags } from "@/lib/merge-pure"
import { focusFirst } from "@/lib/nav"
import { showEpisodes } from "@/lib/play-next"
import { sourceOf, srcOfId } from "@/lib/sources"
import { useApp } from "@/lib/store"
import type { Item } from "@/lib/types"
import { resumePoint } from "./use-tracking"
import { mmss, describe, isEpisode } from "./util"

/* Resume of a title that other sources have too (the TV app's screens/resume.rs): go on where it was watched, or switch, at the
   same place. With no other copy found it just plays. */

/** `stream`: what a Stremio title does about the stream it was last played from, when that was asked here already. */
export type Session = { queue: Item[]; index: number; start?: boolean; stream?: "keep" | "list" }
type Copy = { item: Item; queue: Item[]; index: number }
export type Elsewhere = { at: number; copies: () => Promise<Copy[]> }

/** Other copies offered. */
const MOST = 4
/** Nothing is drawn while the sources answer this fast. */
const WAIT_MS = 400

/** What there is to ask about before `session` plays; undefined: nothing. */
export function elsewhere({ queue, index, start }: Session): Elsewhere | undefined {
  const item = queue[index]
  if (!item || start || item.kind === "live") return
  const at = resumePoint(item, false)
  if (!at) return
  const { byId, primaryOf } = useCatalog.getState()
  /** The other sources' copies of a film or show. */
  const others = (of: Item) => {
    const p = primaryOf.get(of.id) ?? byId.get(of.id) ?? of
    return [p, ...(p.alts ?? [])].filter((x) => srcOfId(x.id) !== srcOfId(of.id)).slice(0, MOST)
  }
  if (!isEpisode(item.id)) {
    const films = others(item)
    return films.length ? { at, copies: () => Promise.resolve(films.map((x) => ({ item: x, queue: [x], index: 0 }))) } : undefined
  }
  const show = item.series ? byId.get(item.series) : undefined
  const shows = show ? others(show) : []
  if (!show || !shows.length) return
  // the episode with the same numbers, in each other source's list of the show
  const copies = async () => {
    const cur = (await showEpisodes(show)).find((e) => e.item.id === item.id)
    if (!cur) return []
    const got = await Promise.allSettled(shows.map(showEpisodes)) // showEpisodes logs a source that fails
    return got.flatMap((r) => {
      if (r.status !== "fulfilled") return []
      const i = r.value.findIndex((e) => e.season === cur.season && e.num === cur.num && !e.missing)
      return i < 0 ? [] : [{ item: r.value[i].item, queue: r.value.map((e) => e.item), index: i }]
    })
  }
  return { at, copies }
}

const progressOf = (id: string) => { const { data, profileId } = useApp.getState(); return data[profileId ?? ""]?.progress[id] }

export function ResumeSource({ session, ask, onPlay }: { session: Session; ask: Elsewhere; onPlay: (s: Session) => void }) {
  const t = useT()
  const item = session.queue[session.index]
  const [copies, setCopies] = useState<Copy[]>()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    let live = true
    const timer = window.setTimeout(() => setSlow(true), WAIT_MS)
    ask.copies().then(
      (list) => { if (!live) return; if (list.length) setCopies(list); else onPlay(session) },
      (e) => { logError(e, { level: "warn", ctx: "Resume: the title in other sources" }); if (live) onPlay(session) },
    )
    return () => { live = false; clearTimeout(timer) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = slow || !!copies
  useEffect(() => { if (shown) requestAnimationFrame(focusFirst) }, [shown])
  if (!shown) return null

  const here = sourceOf(item)
  const mine = progressOf(item.id)
  /** Where a copy goes on: watched there since, that place holds; else where this one was left. */
  const atOf = (c: Copy) => { const q = progressOf(c.item.id); return q && (q.t ?? 0) > (mine?.t ?? 0) && resumePoint(c.item, false) || ask.at }
  const switchTo = (c: Copy) => {
    const at = atOf(c)
    // a title of unknown length still has to be "in progress" for the player to go on from there
    const dur = mine?.dur || item.dur || c.item.dur || at * 2
    useApp.getState().setProgress(c.item.id, at, Math.max(dur, at / 0.9), c.item.series)
    onPlay({ queue: c.queue, index: c.index })
  }
  const { title, sub } = describe(item, t)
  return (
    <div data-modal role="dialog" aria-label={t("player.resume.title")} className="dark m-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black text-white">
      <div className="m-pop my-auto flex w-full max-w-xl flex-col gap-3 p-6">
        <h2 className="text-2xl font-semibold">{t("player.resume.title")}</h2>
        <p dir="auto" className="mb-2 text-muted-foreground">{[title, sub].filter(Boolean).join("  ·  ")}</p>
        <Pill variant="primary" data-autofocus="" onClick={() => onPlay({ ...session, stream: "keep" })}>
          {t("player.resume.here", { source: here?.name ?? "", at: mmss(ask.at) })}
        </Pill>
        {copies?.map((c) => {
          const s = sourceOf(c.item)
          const name = [s?.name, ...versionTags(c.item)].filter(Boolean).join(" · ")
          return <Pill key={c.item.id} onClick={() => switchTo(c)}>{t("player.resume.switch", { source: name, at: mmss(atOf(c)) })}</Pill>
        })}
        {here?.type === "stremio" && <Pill onClick={() => onPlay({ ...session, stream: "list" })}>{t("player.resume.stream")}</Pill>}
        {!copies && <p role="status" className="text-muted-foreground">{t("player.resume.looking")}</p>}
      </div>
    </div>
  )
}
