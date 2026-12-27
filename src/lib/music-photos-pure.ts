// Music and photos on a Jellyfin or Plex server (pure: no '@/' imports, no DOM) so `node scripts/music-photos.check.ts` can run it.

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export type Media = "music" | "photos"
export type MediaKind = "library" | "artist" | "album" | "track" | "folder" | "photo"
export type MediaItem = {
  id: string // `<source id>|<server's id>`
  sid: string
  source: string
  kind: MediaKind
  title: string
  sub?: string // the artist
  num?: number // track number
  dur?: number // seconds
  art?: string // square picture
  full?: string // photo: for the whole screen
  media?: Media // library and folder: what it holds
  part?: string // Plex track: its file's path
  codec?: string // Plex track: its audio codec
}

/** What a browser plays as the file is; any other Plex track is turned into MP3 by the server. */
const PLAYS = ["mp3", "aac", "flac", "vorbis", "pcm"]
export const playsDirect = (codec?: string) => !!codec && PLAYS.some((p) => codec.startsWith(p))

/** The side of a card's picture, and the box of a photo on screen. */
export const ART = 400
export const FULL = { w: 1920, h: 1080 }

export const jfLibraryMedia = (collection: unknown): Media | undefined =>
  collection === "music" ? "music" : collection === "homevideos" || collection === "photos" ? "photos" : undefined
export const plexLibraryMedia = (type: unknown): Media | undefined => (type === "artist" ? "music" : type === "photo" ? "photos" : undefined)

const JF_KINDS: Record<string, MediaKind> = { MusicArtist: "artist", MusicAlbum: "album", Audio: "track", Photo: "photo", PhotoAlbum: "folder", Folder: "folder" }

/** One Jellyfin item. `img` builds an image address: (item id, max width, max height, tag). */
export function jfMedia(m: J, source: string, img: (id: string, w: number, h: number, tag?: string) => string): MediaItem | undefined {
  const kind = JF_KINDS[String(m.Type)]
  if (!kind || !m.Id) return
  const sid = String(m.Id)
  const i: MediaItem = { id: `${source}|${sid}`, sid, source, kind, title: String(m.Name ?? "?") }
  const tag = m.ImageTags?.Primary
  if (tag) i.art = img(sid, ART, ART, tag)
  else if (m.AlbumId && m.AlbumPrimaryImageTag) i.art = img(String(m.AlbumId), ART, ART, m.AlbumPrimaryImageTag) // a track: its album's cover
  if (kind === "photo" && tag) i.full = img(sid, FULL.w, FULL.h, tag)
  if (kind === "album" || kind === "track") {
    const artist = m.AlbumArtist || m.Artists?.[0]
    if (artist) i.sub = String(artist)
  }
  if (kind === "track") {
    if (typeof m.IndexNumber === "number") i.num = m.IndexNumber
    if (m.RunTimeTicks > 0) i.dur = Math.round(m.RunTimeTicks / 1e7)
  }
  if (kind === "folder") i.media = "photos"
  return i
}

/** One Plex entry. `img` builds an image address: (server path, width, height, cover the box or fit inside it). */
export function plexMedia(m: J, source: string, img: (path: string, w: number, h: number, cover: boolean) => string): MediaItem | undefined {
  // an album of photos is a "photo" too, with no file of its own
  const kind: MediaKind | undefined =
    m.type === "artist" || m.type === "album" || m.type === "track" ? m.type : m.type === "photo" ? (m.Media?.length ? "photo" : "folder") : undefined
  if (!kind || !m.ratingKey) return
  const sid = String(m.ratingKey)
  const i: MediaItem = { id: `${source}|${sid}`, sid, source, kind, title: String(m.title ?? "?") }
  const thumb: string | undefined = m.thumb || (kind === "track" ? m.parentThumb || m.grandparentThumb : undefined) || m.composite
  if (thumb) i.art = img(thumb, ART, ART, true)
  if (kind === "photo" && thumb) i.full = img(thumb, FULL.w, FULL.h, false)
  const artist = kind === "track" ? m.originalTitle || m.grandparentTitle : kind === "album" ? m.parentTitle : undefined
  if (artist) i.sub = String(artist)
  if (kind === "track") {
    if (typeof m.index === "number") i.num = m.index
    if (m.duration > 0) i.dur = Math.round(m.duration / 1000)
    const md = m.Media?.[0]
    if (md?.Part?.[0]?.key) i.part = String(md.Part[0].key)
    if (md?.audioCodec) i.codec = String(md.audioCodec)
  }
  if (kind === "folder") i.media = "photos"
  return i
}

/** A new order (Fisher-Yates). */
export function shuffled<T>(list: T[], random: () => number = Math.random): T[] {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
