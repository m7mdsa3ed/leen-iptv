export type Kind = "live" | "movie" | "series"

export interface Item {
  id: string // `${sourceId}|${kind}|${raw}` - unique across sources
  kind: Kind
  name: string
  group: string
  logo?: string
  logoAlt?: string // live: the next-best logo, shown when `logo` fails to load
  url?: string // M3U entries and episodes; Xtream live/movie URLs are built from sid
  sid?: string // Xtream stream_id / series_id
  ext?: string
  part?: string // Plex: key of the file (Media[0].Part[0]) for direct play
  codecs?: string // Plex: "<video>,<audio>" codecs of that file
  imax?: boolean // Plex: edition, label or file name identifies an IMAX version
  epgId?: string // source channel id (tvg-id / epg_channel_id): used to match channel logos by iptv-org id
  archive?: number // live (Xtream tv_archive): days of catch-up the provider keeps; the player offers Start over
  num?: number
  rating?: string
  plot?: string
  genres?: string[] // Plex/Jellyfin: genres come with the catalog
  year?: string
  released?: string // release date YYYY-MM-DD when the source has one (Newest sort)
  added?: number // epoch seconds the source added it (Xtream movie `added` / series `last_modified`, Plex addedAt, Jellyfin DateCreated): Recently added sort
  backdrop?: string
  resume?: number // seconds watched on the server (Plex/Jellyfin)
  dur?: number // seconds
  srcId?: string // source id (also item.id.split("|")[0])
  origGroup?: string // category name in its own source when merged under another display name
  series?: string // episodes: id of the series item
  cats?: string[] // every category its merged same-source copies sit in (first = group); unset = [group]. Read with catsOf
  catAt?: number[] // the place its source gives each of those categories (-1 = none); a Stremio account's saved catalog order
  alts?: Item[] // same title from lower-priority sources (movie/series primary), or the other variants of a channel (Settings > Sources > Group channel variants)
  epTitle?: string // episodes: the episode's own title (TMDB-enriched), shown by the player
  mposter?: boolean // `logo` is the metadata poster saved by Settings > Metadata > Replace posters
  tmdb?: string // movie/series: TMDB id when the source's list carries one (Jellyfin ProviderIds, Plex Guid, Xtream tmdb); matches metadata lists to the catalog
  imdb?: string // same, IMDb id (tt...)
  srcName?: string // the source's own name, kept when a manual metadata match renamed the item (match keys are built from it)
  stream?: import("./meta/facts-pure").StreamFacts // episode file facts when the source returns them with series data
  unlisted?: boolean // Stremio: resolves by id (favorites, history, continue) but is on no list
}

/** One title's watch state on a Plex/Jellyfin server: pos = dur means watched (like markSeen), t = last watched (ms), series = the episode's series item id. */
export type Watch = { id: string; pos: number; dur: number; t: number; series?: string }

/** A manual TMDB match (Settings `metaMatch`): the id, plus what the catalog shows instead of the panel's name/poster. A bare string = id only (older entries). */
export type MetaMatch = string | { id: string; title?: string; year?: string; poster?: string; backdrop?: string }

export interface Source {
  id: string
  name: string
  type: "m3u" | "xtream" | "plex" | "jellyfin" | "stream" | "stremio" // stream = one link, one channel (the TV app's "IPTV stream")
  addons?: string[] // Stremio: manifest addresses added by hand (they can hold their owner's keys)
  login?: { authKey: string; email: string; addons: string[] } // Stremio account: its key, and its addons as last read
  torrentServer?: string // Stremio: a server torrents play through (an address on this device's network, never synced)
  url?: string
  epgUrl?: string // M3U: the TV guide link typed beside the playlist; the TV app reads it, the web has no playlist guide
  server?: string
  user?: string
  pass?: string
  token?: string // Plex server access token (server = chosen connection URI) / Jellyfin AccessToken
  userId?: string // Jellyfin user id
  serverId?: string // Plex machine identifier / Jellyfin server Id
  conns?: { uri: string; local?: boolean; relay?: boolean; protocol?: string }[] // every address plex.tv gave for this server
  connMode?: "auto" | "norelay" | "local" | "remote" // which addresses may be used (default auto); Plex: auto|norelay|local, Jellyfin: auto|local|remote
  localServer?: string // Jellyfin: address on the home network (`server` stays the ACTIVE one)
  remoteServer?: string // Jellyfin / Plex: address reachable over the internet (public domain, Tailscale...); Plex also mirrors it into conns
  enabled?: boolean // default true
  vodExt?: "mp4" | "mkv" | "ts" // Xtream: movies/episodes asked for in this format instead of the one the panel lists (unset = listed)
  color?: string // hex; default per type
  label?: string // short chip text; default per type
}

export interface Profile {
  id: string
  name: string
  color: string
  photo?: string // data URL, square JPEG from lib/photo.ts
  icon?: string // a Lucide name from PROFILE_ICONS (components/gtv), shared with the TV app; a name this build does not know is kept
  pin?: string
  locked: string[] // `${kind}|${group}`
}

export interface Episode {
  id: string
  season: number
  num: number
  title: string
  item: Item
  dur?: string | number // number = seconds (formatted at render); string = raw provider text
  missing?: boolean // listed by the metadata provider, not on the source yet (not aired, or the panel lacks it): shown with its air date, not playable
}
