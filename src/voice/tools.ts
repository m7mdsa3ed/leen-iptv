import { openPalette } from "@/components/tv/search-palette"
import { startSaver } from "@/components/tv/screensaver"
import { useCatalog } from "@/lib/catalog"
import { t } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { explain } from "@/lib/net"
import { playShow, startPlayer } from "@/lib/play-next"
import { useApp } from "@/lib/store"
import { sameLang } from "@/lib/subs-pure"
import type { Item } from "@/lib/types"
import { FITS, SPEEDS } from "@/player/prefs"
import { playerApi, usePlayerHost } from "@/player/host"
import type { Programme } from "@/player/programme"
import { langName } from "@/player/use-tracks"
import { mmss } from "@/player/util"
import { openSection } from "@/settings/open"
import type { SectionKey } from "@/settings/sections"
import { about, brief, byRef, genre, like, mine, onNow, person, programmes, search, wantOf } from "./library"
import type { Call, Fn, Json } from "./live-pure"
import type { Block, Entry, OnNow } from "./store"

/* What the model can do (tv/crates/leen/src/voice/tools.rs): look things up in the library and the metadata, draw what it found, play and
   control video, and move through the app. The TV app's "press a remote button" tool is not here: a page cannot press its own keys. */

/** Results the model gets to read; more only make it slower. */
const READ = 12
const MOST_CARDS = 18, MOST_ROWS = 12

const s = (description: string) => ({ type: "string", description })
const oneOf = (description: string, of: readonly string[]) => ({ type: "string", description, enum: of })

const SECTION: Record<string, SectionKey> = {
  account: "account", profiles: "profiles", sources: "sources", add_source: "sources", metadata: "metadata", fix_matches: "fixes", notifications: "notifications",
  playback_settings: "playback", subtitle_settings: "subtitles", display_settings: "appearance", screen_saver_settings: "appearance", navigation_settings: "browsing",
  voice_settings: "assistant", device_settings: "device", general_settings: "about",
}
const TAB: Record<string, string> = { home: "home", movies: "movies", shows: "series", live: "live", settings: "settings" }
const PLACES = [...Object.keys(TAB), "search", ...Object.keys(SECTION), "chats", "history", "screen_saver", "back"]

const fn = (name: string, description: string, properties: Json, required: string[] = []): Fn => ({ name, description, parameters: { type: "object", properties, required } })
const kind = oneOf("What sort of thing", ["any", "movie", "series", "channel"])
const title = s("Title or channel name, when there is no ref"), ref = s("The ref of a result, like r3")

/** The functions the model may call. */
export const TOOLS: Fn[] = [
  fn("search", "Search the person's movies, shows and live channels in every source. The results are drawn on screen.", { query: s("Title or channel name, in the language it is written in"), kind }, ["query"]),
  fn("title_details", "Everything about one movie or show: plot, cast, ratings, seasons, and whether it is in the library. Drawn on screen.", { ref, title, kind: oneOf("If known", ["movie", "series"]) }),
  fn("recommend", "Titles to watch: like a given title, or popular in a genre. Those in the library come first. Drawn on screen.", { like_ref: ref, like_title: s("Find titles like this one"), genre: s("An English genre name, e.g. Thriller"), kind: oneOf("Movies or series", ["movie", "series"]) }),
  fn("person", "An actor or director: who they are and their titles, those in the library first. Drawn on screen.", { name: s("The person's name in English") }, ["name"]),
  fn("my_rows", "The person's own lists: what they are in the middle of watching, their favorites, the channels they watched last, or what was added lately. Drawn on screen.", { row: oneOf("Which", ["continue_watching", "favorites", "recent_channels", "recently_added"]) }, ["row"]),
  fn("favorite", "Add a movie, show or channel to the person's favorites, or remove it.", { ref, title, kind, remove: { type: "boolean" } }),
  fn("live_now", "What is on now and next on live channels. Without a name: the channel being watched. Drawn on screen.", { channels: s("A channel, a brand or a channel group, e.g. beIN Sports, news") }),
  fn("find_programme", "Find when and on which live channel a programme, match or team is on in the next hours. Drawn on screen.", { query: s("A word or name from the programme's title"), channels: s("Where to look: a channel, a brand or a channel group, e.g. beIN Sports. Without it only the person's favorite and recent channels are looked at") }, ["query"]),
  fn("play", "Start playing. For a series: the episode asked for, else where the person left off.", { ref, title, kind, season: { type: "integer" }, episode: { type: "integer" }, from_start: { type: "boolean", description: "Ignore the resume point" } }),
  fn("open_title", "Open the app's page of a movie or show.", { ref, title, kind }),
  fn("go_to", "Open a part of the app.", { place: oneOf("Where to", PLACES) }, ["place"]),
  fn("app_state", "Which page is open, what is playing and how far in, and the connected sources.", {}),
  fn("change_channel", "While watching live TV: another channel of the list, by number or name, or one up or down.", { number: { type: "integer" }, name: s("Channel name"), direction: oneOf("One channel", ["up", "down"]) }),
  fn("playback", "Control the video that is playing.", { action: oneOf("What to do", ["pause", "resume", "stop", "seek", "jump_to", "restart", "next_episode", "previous_episode", "speed", "picture"]), seconds: { type: "number", description: "seek: seconds to move, negative goes back. jump_to: the position from the start" }, speed: { type: "number", description: "0.5 to 2" }, picture: oneOf("How it fills the screen", ["fit", "fill", "stretch"]) }, ["action"]),
  fn("set_subtitles", "Turn subtitles on in a language, or off.", { language: s("A two-letter language code such as ar or en, or 'off'") }, ["language"]),
  fn("set_audio_language", "Switch the audio track to a language.", { language: s("A two-letter language code such as ar or en") }, ["language"]),
  fn("show", "Draw your own view on screen: a comparison, facts, a list you chose, steps. Use it for answers that are easier to see than to hear. It replaces the view on screen.", {
    blocks: { type: "array", description: "One to three, top to bottom", items: { type: "object", required: ["type"], properties: {
      type: oneOf("titles: cards by refs. channels: channels by refs with their guide. facts: labelled values. table: columns and rows. text: a paragraph", ["titles", "channels", "facts", "table", "text"]),
      heading: s("A short heading"),
      refs: { type: "array", items: { type: "string" }, description: "titles, channels: refs of results" },
      facts: { type: "array", items: { type: "object", properties: { label: s("Short"), value: s("Short") }, required: ["label", "value"] } },
      columns: { type: "array", items: { type: "string" } },
      rows: { type: "array", items: { type: "array", items: { type: "string" } } },
      text: s("text: the paragraph"),
    } } },
  }, ["blocks"]),
  fn("close_assistant", "End the conversation, when the person says they are done.", {}),
]

/** What a tool may do to the conversation. `guide` = what is on arrived for the channels on screen; `leave` = close once the answer has been heard. */
export type Host = { view: (b: Block[] | null) => void; guide: (rows: OnNow[]) => void; leave: () => void; close: () => void }

/** A string argument that says something. */
const str = (a: Json, k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "")
const num = (a: Json, k: string) => (typeof a[k] === "number" && isFinite(a[k] as number) ? (a[k] as number) : undefined)
const plain = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v))
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
/** For the model, so always the same form. */
const hm = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
const dayHm = (at: number) => `${new Date(at).toLocaleDateString("en-GB", { weekday: "long" })} ${hm(at)}`

/** What the conversation says a call is doing; "" = nothing worth a line. */
export function stepOf({ name, args: a }: Call): string {
  switch (name) {
    case "search": return t("ask.step.search", { q: str(a, "query") })
    case "title_details": return str(a, "title") ? t("ask.step.about", { q: str(a, "title") }) : t("ask.step.details")
    case "recommend": return str(a, "genre") ? t("ask.step.search", { q: str(a, "genre") }) : t("ask.step.similar")
    case "person": return t("ask.step.about", { q: str(a, "name") })
    case "my_rows": return t("ask.step.library")
    case "favorite": return t("ask.step.favorite")
    case "live_now": return t("ask.step.guide")
    case "find_programme": return t("ask.step.programme", { q: str(a, "query") })
    case "play": return t("ask.step.play")
    case "open_title": case "go_to": return t("ask.step.open")
  }
  return ""
}

const NEEDS_LIBRARY = new Set(["search", "live_now", "find_programme", "my_rows", "favorite", "play", "open_title"])
const NO_SUCH = "It is not in the connected sources"

/** Carries out one call and returns what the model reads. Never throws. */
export async function run(call: Call, host: Host): Promise<Json> {
  try {
    if (NEEDS_LIBRARY.has(call.name) && !useCatalog.getState().items.length) {
      return { error: useApp.getState().sources.length ? "The library is still loading. Try again in a moment" : "No source is connected yet. The person can add one: go_to add_source" }
    }
    return await act(call.name, call.args, host)
  } catch (e) { return { error: explain(e, "Ask Leen") } }
}

/** The title a call names, by ref or by name. */
async function entry(a: Json, r = "ref", n = "title"): Promise<Entry | string> {
  const known = str(a, r) && byRef(str(a, r))
  if (known) return known
  const name = str(a, n)
  if (!name) return "Give a ref from a result, or a title"
  return (await search(name, wantOf(str(a, "kind"))))[0] ?? `Nothing called "${name}" was found`
}

const briefs = (l: Entry[]) => l.slice(0, READ).map(brief)
const onAir = (l: OnNow[]) => l.slice(0, READ).map((e) => ({
  ...brief(e),
  ...(e.now ? { now: { title: e.now.title, about: e.now.plot, until: hm(e.now.end) } } : {}),
  ...(e.next ? { next: { title: e.next.title, at: hm(e.next.start) } } : {}),
}))

async function act(name: string, a: Json, host: Host): Promise<Json> {
  const titles = (heading: string, l: Entry[]): Json => {
    if (!l.length) return { results: [] }
    host.view([{ type: "titles", heading, list: l.slice(0, MOST_CARDS) }])
    return { results: briefs(l), on_screen: true }
  }
  switch (name) {
    case "search": {
      const q = str(a, "query"), found = await search(q, wantOf(str(a, "kind")))
      if (!found.length) return { results: [], note: "Nothing was found, here or by the metadata providers" }
      const live = found.filter((e) => e.item.kind === "live").slice(0, MOST_ROWS), vod = found.filter((e) => e.item.kind !== "live")
      const draw = (rows: OnNow[]) => host.view([
        ...(vod.length ? [{ type: "titles" as const, heading: `"${q}"`, list: vod.slice(0, MOST_CARDS) }] : []),
        ...(rows.length ? [{ type: "live" as const, heading: t("ask.view.channels"), list: vod.length ? rows.slice(0, 4) : rows }] : []),
      ])
      draw(live) // channels first show without a guide, which can take a while to load
      if (live.length) void onNow(live).then((rows) => { if (rows.some((r) => r.now || r.next)) host.guide(rows) })
      return { results: [...briefs(vod), ...briefs(live)], on_screen: true }
    }
    case "title_details": {
      const e = await entry(a)
      if (typeof e === "string") return { error: e }
      const m = await about(e)
      host.view([{ type: "title", entry: e, meta: m }])
      return {
        ...brief(e), on_screen: true,
        details: {
          plot: m.plot, genres: m.genres, ratings: m.ratings.map((r) => `${r.source} ${r.value}`), directors: m.directors, cast: m.cast.slice(0, 8).map((c) => (c.role ? `${c.name} as ${c.role}` : c.name)),
          minutes: typeof m.runtime === "number" ? Math.round(m.runtime / 60) : m.runtime, age_rating: m.cert, awards: m.awards, status: m.status, seasons: m.seasons, next_episode: m.next && `S${m.next.s} E${m.next.e} on ${m.next.air}`,
        },
      }
    }
    case "recommend": {
      const g = str(a, "genre")
      if (g) {
        const l = await genre(str(a, "kind") === "series" ? "series" : "movie", g)
        return l ? titles(g, l) : { error: "No such genre, or no metadata provider is set up (Settings > Metadata)" }
      }
      const e = await entry(a, "like_ref", "like_title")
      return typeof e === "string" ? { error: e } : titles(t("ask.view.like", { name: e.item.name }), await like(e))
    }
    case "person": {
      const who = await person(str(a, "name"))
      if (!who) return { error: "Nobody by that name was found, or no metadata provider is set up (Settings > Metadata)" }
      const { info: i, titles: l } = who
      host.view([{ type: "person", info: i }, ...(l.length ? [{ type: "titles" as const, heading: t("ask.view.titles"), list: l }] : [])])
      return { name: i.name, born: i.birthday, died: i.deathday, birthplace: i.birthplace, bio: i.bio?.slice(0, 700), known_for: i.credits.slice(0, READ).map((c) => ({ title: c.title, year: c.year, role: c.role })), titles: briefs(l), on_screen: true }
    }
    case "my_rows": {
      const row = str(a, "row")
      return titles(t(row === "favorites" ? "common.favorites" : row === "recent_channels" ? "ask.view.recentChannels" : row === "recently_added" ? "ask.view.added" : "common.continueWatching"), mine(row))
    }
    case "favorite": {
      const e = await entry(a)
      if (typeof e === "string") return { error: e }
      if (e.out) return { error: NO_SUCH }
      const st = useApp.getState(), on = a.remove !== true
      if (!!(st.profileId && st.data[st.profileId]?.favs.includes(e.item.id)) !== on) st.toggleFav(e.item.id)
      return { ok: on ? "added" : "removed", title: e.item.name }
    }
    case "live_now": {
      const q = str(a, "channels"), cur = usePlayerHost.getState().cur, on = cur?.queue[cur.index]
      const l = q ? await search(q, "live") : on?.kind === "live" ? [{ item: on }] : null
      if (!l) return { error: "No live channel is playing: say which channels" }
      if (!l.length) return { error: "No such channel" }
      const rows = await onNow(l.slice(0, MOST_ROWS))
      host.view([{ type: "live", heading: q ? t("ask.view.onNowIn", { q }) : t("ask.view.onNow"), list: rows }])
      return { channels: onAir(rows), on_screen: true }
    }
    case "find_programme": {
      const q = str(a, "query"), found = await programmes(q, str(a, "channels"))
      if (!found.length) return { results: [], note: "Not in the guides that were looked at. Many channels have no guide, and guides only reach a few hours ahead. Try again with other channels" }
      const now = Date.now(), is = (p: Programme) => p.start <= now
      host.view([{ type: "live", heading: t("ask.view.onTv", { q }), list: found.slice(0, MOST_ROWS).map(({ e, p }) => ({ ...e, ...(is(p) ? { now: p } : { next: p }) })) }])
      return { results: found.slice(0, READ).map(({ e, p }) => ({ ...brief(e), programme: p.title, about: p.plot, from: dayHm(p.start), until: hm(p.end), on_now: is(p) })), on_screen: true }
    }
    case "play": {
      const e = await entry(a)
      if (typeof e === "string") return { error: e }
      return play(e, host, { season: num(a, "season"), episode: num(a, "episode") }, a.from_start === true)
    }
    case "open_title": {
      const e = await entry(a)
      if (typeof e === "string") return { error: e }
      if (e.out) { host.view([{ type: "titles", heading: "", list: [e] }]); return { error: NO_SUCH, title: brief(e) } }
      if (e.item.kind === "live") return play(e, host)
      host.view(null)
      useRoute.getState().go("detail", { id: e.item.id })
      return { opened: e.item.name }
    }
    case "go_to": return goTo(str(a, "place"), host)
    case "app_state": return state()
    case "change_channel": return changeChannel(a)
    case "playback": return playback(a)
    case "set_subtitles": case "set_audio_language": return language(name === "set_subtitles", str(a, "language").toLowerCase())
    case "show": return show(a, host)
    case "close_assistant": host.leave(); return { ok: "closing after you say goodbye" }
  }
  return { error: `unknown tool ${name}` }
}

/** Plays a title or channel; a show: the episode asked for, else where the person is. */
export async function play(e: Entry, host: Host, pick?: { season?: number; episode?: number }, start?: boolean): Promise<Json> {
  const i = e.item
  const cannot = (error: string): Json => { host.view([{ type: "titles", heading: "", list: [e] }]); return { error } }
  if (e.out) return cannot(NO_SUCH)
  if (i.kind === "series") {
    const ep = await playShow(i, pick, start)
    if (!ep) return cannot(pick?.season != null || pick?.episode != null ? "The source does not have that episode" : "The source has no episodes of it yet")
    host.view(null); host.leave()
    return { playing: i.name, season: ep.season, episode: ep.num, episode_title: ep.title }
  }
  const queue: Item[] = i.kind === "live" ? useCatalog.getState().byKind.live.filter((x) => x.group === i.group) : [i]
  const at = queue.findIndex((x) => x.id === i.id)
  startPlayer(at < 0 ? [i] : queue, Math.max(0, at), start)
  host.view(null); host.leave()
  return { playing: i.name }
}

function goTo(place: string, host: Host): Json {
  const r = useRoute.getState()
  if (place === "search" || place === "screen_saver") {
    host.close()
    if (place === "search") openPalette(); else startSaver()
    return { ok: `opened ${place}` }
  }
  host.view(null)
  if (TAB[place]) r.reset(TAB[place])
  else if (SECTION[place]) openSection(SECTION[place])
  else if (place === "chats" || place === "history") r.go(place)
  else if (place === "back") r.back()
  else return { error: "There is no such place", places: PLACES }
  return { ok: `opened ${place}` }
}

function state(): Json {
  const stack = useRoute.getState().stack, page = stack[stack.length - 1]
  const p = playerApi.cur, v = document.querySelector<HTMLVideoElement>(".pl-root video")
  const src = useCatalog.getState().sources
  return {
    page: page.name === "settings" && page.p?.sec ? `settings: ${String(page.p.sec)}` : page.name,
    playing: p && { title: p.item.name, episode_title: p.item.epTitle, live: p.live, position: v && !p.live ? mmss(v.currentTime) : undefined, duration: v && !p.live && isFinite(v.duration) ? mmss(v.duration) : undefined, paused: p.E.paused },
    sources: useApp.getState().sources.map((x) => ({ name: x.name, kind: x.type, status: x.enabled === false ? "off" : src[x.id]?.status })),
    time: dayHm(Date.now()),
  }
}

function changeChannel(a: Json): Json {
  const p = playerApi.cur
  if (!p?.live) return { error: "No live channel is playing. Use play with the channel's name" }
  const n = num(a, "number"), name = str(a, "name").toLowerCase(), q = p.queue
  if (n === undefined && !name) {
    const d = str(a, "direction") === "down" ? -1 : 1
    p.zap(d)
    return { now_on: q[(p.idx + d + q.length) % q.length].name }
  }
  const by = (f: (x: string) => boolean) => q.findIndex((c) => f(c.name.toLowerCase()))
  const exact = by((x) => x === name)
  const i = n !== undefined ? q.findIndex((c) => c.num === n) : exact >= 0 ? exact : by((x) => x.includes(name))
  if (i < 0) return { error: "Not in the list being watched. Use play with the channel's name" }
  p.go(i)
  return { now_on: q[i].name }
}

function playback(a: Json): Json {
  const p = playerApi.cur
  if (!p) return { error: "Nothing is playing" }
  const what = str(a, "action"), secs = num(a, "seconds")
  if (p.live && ["seek", "jump_to", "restart", "speed", "next_episode", "previous_episode"].includes(what)) return { error: "Live channels cannot do that" }
  switch (what) {
    case "pause": p.pause(); return { ok: "paused" }
    case "resume": p.play(); return { ok: "playing" }
    case "stop": p.stop(); return { ok: "stopped" }
    case "seek": p.seek(secs ?? 30); return { ok: `moved ${secs ?? 30} seconds` }
    case "jump_to": case "restart": { const at = what === "restart" ? 0 : secs ?? 0; p.seekAt(at); return { ok: `at ${mmss(at)}` } }
    case "next_episode": if (!p.episode || !p.nextItem) return { error: "There is no next episode" }; p.next(); return { ok: "playing the next episode" }
    case "previous_episode": if (!p.episode || p.idx < 1) return { error: "There is no previous episode" }; p.prev(); return { ok: "playing the previous episode" }
    case "speed": {
      const want = num(a, "speed")
      if (!want) return { error: "Say which speed" }
      const near = SPEEDS.reduce((x, y) => (Math.abs(y - want) < Math.abs(x - want) ? y : x), SPEEDS[0] as number)
      p.setSpeed(near)
      return { ok: `${near}x` }
    }
    case "picture": {
      const i = FITS.indexOf(({ fit: "contain", fill: "cover", stretch: "fill" } as const)[str(a, "picture") as "fit"])
      if (i < 0) return { error: "Say fit, fill or stretch" }
      p.setFit(i)
      return { ok: "done" }
    }
  }
  return { error: `unknown action ${what}` }
}

function language(subs: boolean, want: string): Json {
  const p = playerApi.cur
  if (!p) return { error: "Nothing is playing" }
  const T = p.T, tracks = subs ? T.subs : T.audio
  if (subs && ["", "off", "none", "no"].includes(want)) { T.pickSub(-1); return { ok: "subtitles off" } }
  // a server says each track's language; a stream only names it, in its own language or in English
  const tagged = subs ? p.S.tracks.subs : p.S.tracks.audio
  const names = [want, langName(want, "en"), langName(want, want)].map((x) => x.toLowerCase())
  const to = tracks.find((x) => sameLang(want, tagged.find((y) => y.id === x.id)?.lang)) ?? tracks.find((x) => names.some((n) => n.length > 2 && `${x.label} ${x.detail ?? ""}`.toLowerCase().includes(n)))
  if (!to) return { error: subs ? "No subtitles in that language in this video. They can be searched for online in the player's Audio & subtitles panel" : "No audio track in that language", there_are: tracks.map((x) => x.label) }
  if (subs) T.pickSub(to.id); else T.pickAudio(to.id)
  return { ok: to.label }
}

/** The view the model composed; answers what could not be drawn. */
async function show(a: Json, host: Host): Promise<Json> {
  const blocks: Block[] = [], problems: string[] = []
  for (const raw of list(a.blocks).slice(0, 4)) {
    const b = (raw ?? {}) as Json, heading = str(b, "heading")
    const found = list(b.refs).map((r) => byRef(plain(r))).filter((e): e is Entry => !!e)
    switch (b.type) {
      case "titles": found.length ? blocks.push({ type: "titles", heading, list: found.slice(0, MOST_CARDS) }) : problems.push("titles needs refs of results"); break
      case "channels": found.length ? blocks.push({ type: "live", heading, list: await onNow(found.slice(0, MOST_ROWS)) }) : problems.push("channels needs refs of results"); break
      case "facts": {
        const rows = list(b.facts).map((f): [string, string] => [plain((f as Json)?.label), plain((f as Json)?.value)]).filter(([k, v]) => k && v).slice(0, MOST_ROWS)
        rows.length ? blocks.push({ type: "facts", heading, rows }) : problems.push("facts needs facts with a label and a value")
        break
      }
      case "table": {
        const columns = list(b.columns).map(plain), rows = list(b.rows).map((r) => list(r).map(plain)).slice(0, MOST_ROWS)
        columns.length && rows.length ? blocks.push({ type: "table", heading, columns, rows }) : problems.push("table needs columns and rows")
        break
      }
      case "text": str(b, "text") ? blocks.push({ type: "text", heading, body: str(b, "text") }) : problems.push("text needs text"); break
      default: problems.push("unknown block type")
    }
  }
  if (blocks.length) host.view(blocks)
  return { blocks_shown: blocks.length, ...(problems.length ? { problems } : {}) }
}
