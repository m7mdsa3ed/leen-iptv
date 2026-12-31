import { useEffect, useState } from "react"
import { useApp } from "@/lib/store"
import { useSourceOf } from "@/lib/sources"
import { mixed, px, pxStream } from "@/lib/net"
import type { Item } from "@/lib/types"
import type { StreamQ } from "@/lib/quality"
import { plexDirectUrl, plexStreamUrl, plexSubtitle, plexTracks } from "@/lib/plex"
import { jellyfinStreamUrl, jellyfinSubtitle, jellyfinTracks } from "@/lib/jellyfin"
import type { SrvTrack } from "@/lib/plex-pure"
import { vodExt, withVodExt, xtreamShiftUrl, xtreamUrl } from "@/lib/xtream"
import { fileUrl } from "./engine-pure"
import { useStream, type Ask } from "./use-stream"

/** Audio / subtitle picked on a media server (its own track ids). */
export type Picked = { audio?: number; sub?: number }
/** Live catch-up (Xtream tv_archive): play the channel from `start` (server-time stamp) for `minutes`, instead of live. */
export type Shift = { id: string; start: string; minutes: number }
const NONE = { audio: [] as SrvTrack[], subs: [] as SrvTrack[] }

/**
 * Which URL plays `item`, and how. Plex and Jellyfin play DIRECT from the browser to the server (it can be on the viewer's LAN while
 * the app is served from elsewhere, where the app's proxy could not reach it); the proxy only for mixed content, when forced in
 * Settings, or after the direct manifest failed (`toProxy`). Plex Original plays the file itself and falls back to the transcoder when
 * this device can't decode it (`fallback`). Media servers also list their audio / subtitle tracks; a text subtitle is fetched as WebVTT
 * (`sidecar`), anything else is burned into a new stream. A Stremio title plays the stream picked of its addons' (`stream`,
 * use-stream.ts; `ask` = let the viewer pick), https ones direct like a media server's: `url` is empty until then.
 */
export function useSource(item: Item, q: StreamQ, picked: Picked, shift?: Shift | null, ask?: Ask) {
  const settings = useApp((s) => s.settings)
  const live = item.kind === "live"
  const src = useSourceOf(item)
  const plex = src?.type === "plex" ? src : null
  const jf = src?.type === "jellyfin" ? src : null
  const mediaServer = !!(plex || jf)
  const stream = useStream(item, src, ask ?? false)
  const stremio = src?.type === "stremio"

  const [srv, setSrv] = useState({ id: "", ...NONE }) // tagged with the item it belongs to
  useEffect(() => {
    if (live || !mediaServer) return
    let on = true
    const done = (r: typeof NONE) => { if (on) setSrv({ id: item.id, ...r }) }
    void (plex ? plexTracks(plex, item) : jellyfinTracks(jf!, item)).then(done, () => done(NONE))
    return () => { on = false }
  }, [item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const tracks = srv.id === item.id ? srv : NONE

  const text = mediaServer ? tracks.subs.find((x) => x.id === picked.sub && x.text) : undefined
  const [vtt, setVtt] = useState({ key: "", text: "" })
  useEffect(() => {
    if (!text) return
    let on = true
    const key = `${item.id}|${text.id}`
    const put = (t: string) => { if (on) setVtt({ key, text: t }) }
    void (plex ? plexSubtitle(plex, item, text, { alive: () => on, onUpdate: put }) : jellyfinSubtitle(jf!, item, text.id)).then(put, () => put(""))
    return () => { on = false }
  }, [item.id, text?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const sidecar = text && vtt.key === `${item.id}|${text.id}` ? vtt.text : null

  const burn = { audio: picked.audio, sub: text ? undefined : picked.sub } // a text subtitle is a sidecar, never burned in
  const [noFile, setNoFile] = useState("") // item whose Plex file the <video> refused
  const [asFile, setAsFile] = useState("") // Xtream VOD whose playlist hls.js gave up on: played as <id>.mp4
  const file = plex && noFile !== item.id ? plexDirectUrl(plex, item, q, burn) : undefined
  const shifted = live && shift?.id === item.id && src?.type === "xtream" && item.sid ? shift : null
  const xvod = src?.type === "xtream" && !live
  const raw0 = stremio ? stream.url
    : shifted ? xtreamShiftUrl(src!, item.sid!, shifted.start, shifted.minutes)
    : (xvod && item.url ? withVodExt(src!, item.url) : item.url) ?? file ?? (plex ? plexStreamUrl(plex, item, q, burn) : jf ? jellyfinStreamUrl(jf, item, q, burn) : xtreamUrl(src!, live ? "live" : "movie", item.sid!, live ? settings.liveExt : vodExt(src!, item.ext)))
  const asMp4 = xvod ? fileUrl(raw0) : null
  const raw = asMp4 && asFile === item.id ? asMp4 : raw0
  const [proxied, setProxied] = useState("") // raw URL whose direct manifest failed
  const own = mediaServer || stremio
  const torrent = stremio && stream.torrent
  const direct = torrent || (own && !mixed(raw) && !settings.proxyStreams && proxied !== raw)
  const url = !raw || direct ? raw : own && mixed(raw) ? px(raw, settings.proxy) : pxStream(raw, settings)

  return {
    live, src, plex, jf, mediaServer, stream, raw, url, direct, filed: raw !== raw0, tracks, tracksReady: srv.id === item.id, sidecar, shifted: !!shifted,
    toProxy: () => setProxied(raw),
    fallback: file ? () => setNoFile(item.id) : undefined,
    toFile: asMp4 && asFile !== item.id ? () => setAsFile(item.id) : undefined,
  }
}
