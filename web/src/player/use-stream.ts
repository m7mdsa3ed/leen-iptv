import { useEffect, useState } from "react"
import { hideUrl } from "@/lib/diagnostics/redact"
import { useT } from "@/lib/i18n"
import { mixed, px } from "@/lib/net"
import { browserCaps, checkTorrentServer, lastStream, pickedStream, pickStream, stremio, stremioSays } from "@/lib/stremio"
import type { Found, Left, Sub } from "@/lib/stremio/core-pure"
import { decodeSub, sameLang, toWebVtt } from "@/lib/subs-pure"
import type { Item, Source } from "@/lib/types"

export type AddonSub = Sub & { from: string }
type Listed = { id: string; list: Found[]; note: string; err: string; failed?: boolean; offer?: Found }

/**
 * Which of a Stremio title's streams plays, and the subtitles the addons have for it. One picked already plays. The title
 * the player was opened for is asked about (`ask`) when there is more than one, as the TV's picker does: first whether to
 * go on with the one it (or its show) was last played from ("keep" and "list": that was answered before the player opened).
 * Any other change of item goes on with that one, else the first.
 */
export type Ask = boolean | "keep" | "list"
export function useStream(item: Item, src: Source | null | undefined, ask: Ask) {
  const t = useT()
  const on = src?.type === "stremio" ? src : null
  const [, setN] = useState(() => { if (ask && on) pickStream(item, null); return 0 }) // Play asks again
  const redraw = () => setN((n) => n + 1)
  const chosen = on ? pickedStream(item.id) : undefined
  const [got, setGot] = useState<Listed | null>(null)
  const [tries, setTries] = useState(0)
  /** A torrent is played only once its server answers and, for an episode, knows the file. */
  const take = async (f: Found) => {
    if (f.torrent && on?.torrentServer) {
      await checkTorrentServer(on.torrentServer)
      f = await (await stremio(on)).ready(item, f)
    }
    pickStream(item, f)
    redraw()
  }
  const failed = (list: Found[]) => (e: Error) => setGot({ id: item.id, list, note: stremioSays(e), err: "", failed: true })

  useEffect(() => {
    if (!on || pickedStream(item.id)) return
    let live = true
    setGot(null)
    const note = (left: Left) => [
      left.torrents ? t("player.streams.torrents", { n: left.torrents }) : "",
      left.headers ? t("player.streams.headers", { n: left.headers }) : "",
      left.others ? t("player.streams.others", { n: left.others }) : "",
      left.silent.length ? t("player.streams.silent", { who: left.silent.join(", ") }) : "",
    ].filter(Boolean).join(" ")
    void stremio(on).then((x) => x.streams(item, browserCaps())).then((r) => {
      if (!live) return
      const why = [!r.list.length && r.left.filtered ? t("settings.stremio.allHidden") : "", note(r.left)].filter(Boolean).join(" ")
      const last = lastStream(item, r.list)
      const only = r.list.length === 1 && !why ? r.list[0] : undefined
      const one = !ask ? last ?? r.list[0] : ask === "keep" ? last ?? only : only
      setGot({ id: item.id, list: r.list, note: why, err: "", offer: ask === true && !one ? last : undefined })
      if (one) void take(one).catch((e: Error) => { if (live) failed(r.list)(e) })
    }, (e: Error) => { if (live) setGot({ id: item.id, list: [], note: "", err: stremioSays(e) }) })
    return () => { live = false }
  }, [item.id, on?.id, tries]) // eslint-disable-line react-hooks/exhaustive-deps
  const listed = got?.id === item.id ? got : null

  const [subs, setSubs] = useState({ url: "", list: [] as AddonSub[] })
  useEffect(() => {
    if (!on || !chosen) return
    let live = true
    const put = (list: AddonSub[]) => { if (live) setSubs({ url: chosen.url, list }) }
    void stremio(on).then((x) => x.subtitles(item, chosen)).then((list) => { for (const s of list) hideUrl(s.url); put(list) }, () => put([]))
    return () => { live = false }
  }, [item.id, chosen?.url]) // eslint-disable-line react-hooks/exhaustive-deps
  const subsReady = !!chosen && subs.url === chosen.url

  return {
    url: chosen?.url ?? "",
    /** the list has to be on screen: a choice to make, or nothing to play */
    needs: !!on && !chosen && (ask || (!!listed && (!listed.list.length || !!listed.failed))),
    /** the picked one is a torrent: its link goes to the torrent server as it is, never through the app's proxy */
    torrent: !!chosen?.torrent,
    listed,
    /** not the one offered: the list instead */
    other: () => setGot((g) => g && { ...g, offer: undefined }),
    pick: (f: Found) => void take(f).catch(failed(listed?.list ?? [])),
    retry: () => setTries((n) => n + 1),
    subs: subsReady ? subs.list : NONE,
    subsReady,
  }
}
const NONE: AddonSub[] = []

/** An addon's subtitle file as WebVTT: straight from where it is, or through the proxy when the browser is not let. */
export async function addonSub(s: AddonSub, proxy: string): Promise<string> {
  const get = async (u: string) => {
    const r = await fetch(u)
    if (!r.ok) throw new Error(`${s.from}: HTTP ${r.status}`)
    return new Uint8Array(await r.arrayBuffer())
  }
  const bytes = mixed(s.url) ? await get(px(s.url, proxy)) : await get(s.url).catch(() => get(px(s.url, proxy)))
  const lang = ["ar", "fa", "ur", "ru", "uk", "bg", "sr", "el", "tr", "he"].find((c) => sameLang(c, s.lang)) ?? "" // the legacy code page of an old file
  const vtt = toWebVtt(s.file ?? s.url, decodeSub(bytes, lang))
  if (!vtt.includes("-->")) throw new Error(`${s.from}: not a subtitle file`)
  return vtt
}
