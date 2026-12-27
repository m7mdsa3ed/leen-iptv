// Music and photos from the Jellyfin and Plex sources. Nothing is loaded with the catalog: the libraries are asked
// for once, and their pages when they are opened.
import { create } from "zustand"
import { logError } from "./errlog"
import { jfUrl, normServer } from "./jellyfin-pure"
import { mixed, plexFetch, px, pxStream } from "./net"
import { jfDeviceId } from "./jellyfin"
import { jfLibraryMedia, jfMedia, plexLibraryMedia, plexMedia, playsDirect, type Media, type MediaItem } from "./music-photos-pure"
import { plexSessionId, plexUrl } from "./plex"
import { buildUrl } from "./plex-pure"
import { useApp } from "./store"
import type { Source } from "./types"

export type { Media, MediaItem }
export { shuffled } from "./music-photos-pure"

/** One row of a page. `key` names it; `lib` says which library it is of, when there are several. */
export type MediaShelf = { key: "recent" | "artists" | "albums" | "items"; title?: string; lib?: string; items: MediaItem[] }

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const RECENT = 24
const MANY = 500

const proxy = () => useApp.getState().settings.proxy
const viaProxy = (u: string) => (mixed(u) ? px(u, proxy()) : u)
const source = (id: string): Source => {
  const s = useApp.getState().sources.find((x) => x.id === id)
  if (!s) throw new Error("no such source")
  return s
}
const some = (list: (MediaItem | undefined)[]) => list.filter((i): i is MediaItem => !!i)

/* ---------- Jellyfin ---------- */
async function jfGet(s: Source, path: string, params: Record<string, string | number> = {}): Promise<J> {
  const url = jfUrl(normServer(s.server ?? ""), path, params, s.token)
  return (await plexFetch(url, proxy(), { headers: { Accept: "application/json" } }, 20000)).json()
}
async function jfList(s: Source, path: string, params: Record<string, string | number>) {
  const r = await jfGet(s, path, { userId: s.userId!, Fields: "PrimaryImageAspectRatio", ...params })
  const img = (id: string, w: number, h: number, tag?: string) =>
    viaProxy(jfUrl(normServer(s.server ?? ""), `/Items/${id}/Images/Primary`, { maxWidth: w, maxHeight: h, quality: 90, tag }))
  return some(((r.Items ?? []) as J[]).map((m) => jfMedia(m, s.id, img)))
}

/* ---------- Plex ---------- */
async function plexGet(s: Source, path: string, params: Record<string, string | number> = {}): Promise<J> {
  const url = plexUrl((s.server ?? "").replace(/\/+$/, ""), path, params, s.token)
  return (await (await plexFetch(url, proxy(), { headers: { Accept: "application/json" } })).json()).MediaContainer ?? {}
}
async function plexList(s: Source, path: string, params: Record<string, string | number> = {}, size = MANY) {
  const c = await plexGet(s, path, { "X-Plex-Container-Start": 0, "X-Plex-Container-Size": size, ...params })
  const base = (s.server ?? "").replace(/\/+$/, "")
  const img = (path: string, width: number, height: number, cover: boolean) =>
    viaProxy(buildUrl(base, "/photo/:/transcode", { width, height, minSize: cover ? 1 : 0, upscale: cover ? 1 : 0, url: path }, s.token))
  return some(((c.Metadata ?? []) as J[]).map((m) => plexMedia(m, s.id, img)))
}

/* ---------- both ---------- */
/** The music and photo libraries of one server. */
export async function mediaLibraries(s: Source): Promise<MediaItem[]> {
  const lib = (sid: string, title: unknown, media: Media, art?: string): MediaItem => ({ id: `${s.id}|${sid}`, sid, source: s.id, kind: "library", title: String(title), media, art })
  if (s.type === "jellyfin") {
    const views = ((await jfGet(s, `/Users/${s.userId}/Views`)).Items ?? []) as J[]
    return some(views.map((v) => { const m = jfLibraryMedia(v.CollectionType); return m && lib(String(v.Id), v.Name, m) }))
  }
  const dirs = ((await plexGet(s, "/library/sections")).Directory ?? []) as J[]
  return some(dirs.map((d) => { const m = plexLibraryMedia(d.type); return m && lib(String(d.key), d.title, m) }))
}

/** What is inside a library, an artist, an album or a photo folder. */
export async function openMedia(item: MediaItem): Promise<MediaShelf[]> {
  const s = source(item.source)
  const jf = s.type === "jellyfin"
  const sid = encodeURIComponent(item.sid)
  const shelf = (key: MediaShelf["key"], items: MediaItem[]): MediaShelf => ({ key, title: key === "items" ? item.title : undefined, items })
  if (item.kind === "library" && item.media === "music") {
    const [recent, artists] = await Promise.all(jf
      ? [
          jfList(s, `/Users/${s.userId}/Items`, { ParentId: item.sid, IncludeItemTypes: "MusicAlbum", Recursive: "true", SortBy: "DateCreated", SortOrder: "Descending", Limit: RECENT }),
          jfList(s, "/Artists/AlbumArtists", { parentId: item.sid, SortBy: "SortName", Limit: MANY }),
        ]
      : [
          // 9 is an album, 8 an artist
          plexList(s, `/library/sections/${sid}/all`, { type: 9, sort: "addedAt:desc" }, RECENT),
          plexList(s, `/library/sections/${sid}/all`, { type: 8, sort: "titleSort" }),
        ])
    return [shelf("recent", recent), shelf("artists", artists)].filter((x) => x.items.length)
  }
  if (item.kind === "artist") {
    const albums = jf
      ? await jfList(s, `/Users/${s.userId}/Items`, { AlbumArtistIds: item.sid, IncludeItemTypes: "MusicAlbum", Recursive: "true", SortBy: "ProductionYear,SortName" })
      : await plexList(s, `/library/metadata/${sid}/children`)
    return [shelf("albums", albums)]
  }
  if (item.kind === "album") {
    const tracks = jf
      ? await jfList(s, `/Users/${s.userId}/Items`, { ParentId: item.sid, SortBy: "ParentIndexNumber,IndexNumber,SortName" })
      : await plexList(s, `/library/metadata/${sid}/children`)
    return [shelf("items", tracks.filter((t) => t.kind === "track"))]
  }
  // a photo library or folder: its folders and photos (videos belong to the video pages)
  const inside = jf
    ? await jfList(s, `/Users/${s.userId}/Items`, { ParentId: item.sid, IncludeItemTypes: "Folder,PhotoAlbum,Photo", SortBy: "IsFolder,SortName", Limit: MANY })
    : await plexList(s, item.kind === "library" ? `/library/sections/${sid}/all` : `/library/metadata/${sid}/children`)
  return [shelf("items", inside)]
}

/** The shelves of several items (a tab's libraries). One that does not answer is left out, unless none does. */
export async function openAll(items: MediaItem[]): Promise<MediaShelf[]> {
  const got = await Promise.allSettled(items.map(openMedia))
  const out: MediaShelf[] = []
  got.forEach((r, n) => {
    if (r.status === "rejected") return logError(r.reason, { level: "warn", ctx: `${items[n].title}: not loaded` })
    for (const x of r.value) out.push(items.length > 1 ? { ...x, lib: items[n].title } : x)
  })
  const failed = got.find((r) => r.status === "rejected")
  if (!out.length && failed) throw (failed as PromiseRejectedResult).reason
  return out
}

/** The address a track is played from. */
export function trackUrl(t: MediaItem): string {
  const s = source(t.source)
  const base = (s.server ?? "").replace(/\/+$/, "")
  const settings = useApp.getState().settings
  const stream = (u: string) => (mixed(u) ? pxStream(u, settings) : u)
  if (s.type === "jellyfin")
    return stream(jfUrl(normServer(base), `/Audio/${t.sid}/universal`, {
      UserId: s.userId, DeviceId: jfDeviceId(), Container: "mp3,aac,m4a|aac,m4b|aac,flac,ogg,oga,wav", TranscodingContainer: "mp3",
      TranscodingProtocol: "http", AudioCodec: "mp3", MaxStreamingBitrate: 140000000,
    }, s.token))
  if (t.part && playsDirect(t.codec)) return stream(plexUrl(base, t.part, {}, s.token))
  return stream(plexUrl(base, "/music/:/transcode/universal/start.mp3", {
    path: `/library/metadata/${t.sid}`, mediaIndex: 0, partIndex: 0, protocol: "http", directPlay: 0, directStream: 0, musicBitrate: 320,
    session: `${plexSessionId}-${t.sid}`, "X-Plex-Platform": "Chrome",
  }, s.token))
}

/* ---------- which libraries there are ---------- */
/** By source id: what was found, and the address and sign-in it was asked with. */
export const useLibs = create<{ by: Record<string, { key: string; libs: MediaItem[] }> }>(() => ({ by: {} }))

export function loadLibraries(s: Source) {
  const key = `${s.server}|${s.token}`
  if (useLibs.getState().by[s.id]?.key === key) return
  const put = (libs: MediaItem[]) => useLibs.setState((st) => (st.by[s.id] && st.by[s.id].key !== key ? st : { by: { ...st.by, [s.id]: { key, libs } } }))
  useLibs.setState((st) => ({ by: { ...st.by, [s.id]: { key, libs: [] } } })) // asked: not twice
  mediaLibraries(s).then(put, (e) => {
    logError(e, { level: "warn", ctx: `${s.name}: no music or photo libraries` })
    useLibs.setState((st) => { const by = { ...st.by }; if (by[s.id]?.key === key) delete by[s.id]; return { by } }) // asked again with the next page
  })
}
