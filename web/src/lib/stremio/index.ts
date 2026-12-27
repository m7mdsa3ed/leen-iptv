// The app's side of a Stremio source: one connection per source, how its requests travel, and the stream picked for a title.
import { hideUrl } from "../diagnostics/redact"
import { logError } from "../errlog"
import { t } from "../i18n"
import { useNotify } from "../notify"
import { mixed, px } from "../net"
import { useApp } from "../store"
import type { Item, Source } from "../types"
import { aboutOf, addonUrl, CINEMETA, type Caps, type Found } from "./core-pure"
import { Stremio, StremioError, type Env } from "./client"

const sourceId = (itemId: string) => itemId.slice(0, itemId.indexOf("|"))

export const stremioEnv = (): Env => ({
  // http from an https page has to go through the app's proxy
  via: (url) => (mixed(url) ? px(url, useApp.getState().settings.proxy) : url),
  fetch: (url, init) => fetch(url, init),
})

const open = new Map<string, { sig: string; s: Promise<Stremio> }>()
const live = new Map<string, Stremio>() // the ones that have connected
const sigOf = (s: Source) => JSON.stringify([s.addons ?? [], s.login?.authKey ?? "", s.name, s.torrentServer ?? ""])

/** The source, connected. `fresh` asks the account and the addons again (a refresh); what was read of the library stays. */
export function stremio(source: Source, fresh = false): Promise<Stremio> {
  const had = open.get(source.id), sig = sigOf(source)
  if (had && had.sig === sig && !fresh) return had.s
  for (const url of [...(source.addons ?? []), ...(source.login?.addons ?? [])]) hideUrl(url)
  const s = (async () => {
    const x = (had && had.sig === sig ? await had.s.catch(() => null) : null) ?? new Stremio(source, stremioEnv())
    x.source = source
    for (const msg of await x.connect()) logError(msg, { kind: "network", level: "warn", ctx: "Stremio: an addon is left out" })
    for (const url of x.accountAddons) hideUrl(url)
    if (x.ended) useNotify.getState().push({ title: source.name, body: t("source.stremio.ended") })
    live.set(source.id, x)
    // the account's addons as they are now stand in while Stremio does not answer
    const login = useApp.getState().sources.find((y) => y.id === source.id)?.login
    if (login && login.authKey === source.login?.authKey && String(login.addons) !== String(x.accountAddons)) useApp.getState().updateSource(source.id, { login: { ...login, addons: x.accountAddons } })
    return x
  })()
  open.set(source.id, { sig, s })
  s.catch(() => { if (open.get(source.id)?.s === s) open.delete(source.id) })
  return s
}
export const closeStremio = (id: string) => { open.delete(id); live.delete(id) }

/** Whether a title is in the account's library; null where there is none to ask (signed out, an episode, not Stremio's). */
export const stremioEnded = (sourceId: string) => !!live.get(sourceId)?.ended
export const inLibrary = (item: Item): boolean | null => live.get(sourceId(item.id))?.inLibrary(item) ?? null
export function setInLibrary(item: Item, on: boolean, done?: () => void) {
  const source = useApp.getState().sources.find((s) => s.id === sourceId(item.id))
  if (source) writeStremio(source, (x) => x.setInLibrary(item, on).then(done))
}

/** A title's page from its addons; what the account knows was watched of it joins the app's progress. */
export async function stremioDetail(source: Source, item: Item) {
  const d = await (await stremio(source)).detail(item)
  useApp.getState().pullProgress(d.watches)
  return { ...aboutOf(d.meta), episodes: d.episodes }
}

/** A change of the account nobody waits for: a failure is said, not thrown. `quiet` (playback) says only that the sign-in ended. */
export function writeStremio(source: Source, what: (x: Stremio) => Promise<unknown>, quiet?: boolean) {
  void stremio(source).then(what).catch((e: Error) => {
    logError(e.message, { kind: "network", level: "warn", ctx: "Stremio: a change was not saved" })
    if (!quiet || (e instanceof StremioError && e.ended)) useNotify.getState().push({ title: source.name, body: stremioSays(e) })
  })
}
export const stremioSays = (e: Error) => (e instanceof StremioError && e.ended ? t("source.stremio.ended") : e.message)

/** What this browser plays, asked once. */
let caps: Caps | undefined
export function browserCaps(): Caps {
  if (caps) return caps
  const v = document.createElement("video")
  const can = (type: string) => v.canPlayType(type) !== ""
  return (caps = {
    hevc: can('video/mp4; codecs="hvc1.1.6.L93.B0"'), av1: can('video/mp4; codecs="av01.0.05M.08"'),
    ac3: can('audio/mp4; codecs="ac-3"'), eac3: can('audio/mp4; codecs="ec-3"'), dts: can('audio/mp4; codecs="dtsc"'),
    mkv: can("video/x-matroska") || can("video/webm"),
  })
}

/* ---------- the stream picked for a title, and the release the next episode goes on with ---------- */
const picked = new Map<string, Found>()
const releases = new Map<string, string>() // source id -> addon + bingeGroup of what played last
const release = (f: Found) => (f.stream.bingeGroup ? `${f.from}\n${f.stream.bingeGroup}` : "")

export const pickedStream = (itemId: string) => picked.get(itemId)
export function pickStream(item: Item, f: Found | null) {
  if (!f) return void picked.delete(item.id)
  picked.set(item.id, f)
  hideUrl(f.url)
  releases.set(sourceId(item.id), release(f))
}
/** The one of `list` from the release that played last. */
export const sameRelease = (item: Item, list: Found[]) => { const r = releases.get(sourceId(item.id)); return r ? list.find((f) => release(f) === r) : undefined }

/** That something answers at the torrent server's address. No-cors: a Stremio server lets only Stremio's own sites read it.
    Chrome asks the person here before a website may reach this device or network. */
export async function checkTorrentServer(server: string) {
  await fetch(`${server}/settings`, { mode: "no-cors", signal: AbortSignal.timeout?.(60000) }).catch(() => { throw new Error(t("source.stremio.noServer", { at: server })) })
}

/** The source's first link brings Stremio's own catalogs with it, as Stremio does. */
export const firstAddons = (link: string) => [...new Set([CINEMETA, addonUrl(link)])]
