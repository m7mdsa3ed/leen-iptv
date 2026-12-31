// node scripts/stremio.check.ts: the Stremio core against what stremio-core writes, recorded addon answers and the TV app's cases.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { passesTags, addonUrl, episodesOf, has, itemOf, readManifest, readMeta, readStream, required, resourceUrl, runtime, shown, sift, sortStreams, nothingLeft, serverUrl, torrentLink, torrentOf, torrentReady, streamMark, markedStream, usable, watchOrder, type Meta, type Obj, type Video } from "../src/lib/stremio/core-pure.ts"
import { left, markTitle, markVideos, newEntry, packWatched, played, readTitle, readWatched, Watching } from "../src/lib/stremio/library-pure.ts"
import { approved, newLink, signIn, Stremio, type Env } from "../src/lib/stremio/client.ts"
import type { Source } from "../src/lib/types.ts"

// how near a torrent is to starting (the TV's torrents.rs has the same numbers)
assert.equal(torrentReady({ peers: 12, downloadSpeed: 550000.5, downloaded: 1048576, streamLen: 524288000 }), 42)
assert.equal(torrentReady({ peers: 40, downloadSpeed: 5e6, downloaded: 1e9, streamLen: 1e9 }), 99)
assert.equal(torrentReady(null), 0)

// a stream known again without its link (the TV's streams.rs has the same cases)
{
  const found = (from: string, s: Obj) => ({ stream: readStream(s)!, url: "https://x.example/key/f.mkv", addon: 0, from, torrent: torrentOf(readStream(s)!) })
  const hash = "a".repeat(40)
  const pack = (fileIdx: number) => ({ infoHash: hash, fileIdx })
  const debrid = (filename: string, bingeGroup: string) => ({ url: `https://x.example/${filename}`, behaviorHints: { filename, bingeGroup } })
  const list = [found("A", debrid("one.mkv", "hd")), found("A", debrid("two.mkv", "4k")), found("T", pack(3)), found("T", pack(4)), found("B", { url: "https://x.example/bare" })]
  const again = (n: number) => markedStream(list, streamMark(list[n]))
  assert.equal(again(1), list[1])
  assert.equal(again(3), list[3])
  assert.ok(!streamMark(list[0]).includes("x.example"))
  assert.equal(streamMark(list[4]), "")
  assert.equal(markedStream(list, streamMark(found("T", pack(9)))), list[2])
  assert.equal(markedStream(list, streamMark(found("A", debrid("e2.mkv", "4k")))), list[1])
  assert.equal(markedStream(list, streamMark(found("C", debrid("e2.mkv", "4k")))), undefined)
}

const TV = new URL("../../tv/crates/leen-stremio/tests/", import.meta.url)
const load = (path: string) => JSON.parse(readFileSync(new URL(path, TV), "utf8"))

/* ---------- watched episodes, as stremio-core packs them ---------- */
type Case = { name: string; videos: unknown[]; field: string; watched: string[]; order: string[] }
const videos = (v: unknown[]) => readMeta({ id: "x", type: "series", videos: v })!.videos
for (const c of load("golden/watched.json") as Case[]) {
  const ids = watchOrder(videos(c.videos))
  const got = await readWatched(c.field, ids)
  if (c.name === "the anchor is gone") { assert.equal(got, null, "Stremio starts anew here, which loses the rest"); continue }
  assert.deepEqual(c.order.filter((id) => got!.seen[got!.ids.indexOf(id)]), c.watched, c.name)
  const again = await packWatched(got!)
  assert.deepEqual(await readWatched(again, ids), got, c.name)
  if (["a recorded show", "the same list", "nothing watched", "no numbers", "all of it"].includes(c.name)) {
    assert.equal(again.slice(0, again.lastIndexOf(":")), c.field.slice(0, c.field.lastIndexOf(":")), c.name)
  }
}
for (const bad of ["a", "a:1", "a:x:eJwTAwAAFwAX", "a:1:!!", "a:0:eJwTAwAAFwAX"]) assert.equal(await readWatched(bad, ["a", "b"]), null, bad)

/* ---------- reading addons ---------- */
const manifest = readManifest(load("fixtures/direct_manifest.json"))!
assert.ok(has(manifest, "stream", "movie", "tt1") && has(manifest, "meta", "series", "own:1") && has(manifest, "stream", "tv", "ch:x"))
assert.ok(!has(manifest, "stream", "movie", "kitsu:1") && !has(manifest, "meta", "series", "tt1"))
assert.equal(readManifest({ name: "Scrapers", scrapers: [] }), null)
assert.deepEqual(required({ type: "movie", id: "new", extra: [{ name: "genre", isRequired: true, options: ["2026"] }], extraSupported: [], extraRequired: [] }, ""), [["genre", "2026"]])
assert.equal(required({ type: "movie", id: "s", extra: [{ name: "search", isRequired: true, options: [] }], extraSupported: [], extraRequired: [] }, ""), null)

for (const [pasted, url] of [
  ["stremio://a.example/x/manifest.json", "https://a.example/x/manifest.json"], ["a.example:7000", "https://a.example:7000/manifest.json"],
  ["https://a.example/k=1/configure", "https://a.example/k=1/manifest.json"], [" http://10.0.0.2/manifest.json#x ", "http://10.0.0.2/manifest.json"],
]) assert.equal(addonUrl(pasted), url, pasted)
for (const bad of ["magnet:?xt=urn", "ftp://a", ""]) assert.throws(() => addonUrl(bad), bad)
assert.deepEqual(usable(["https://v3-cinemeta.strem.io/manifest.json", "http://127.0.0.1:11470/local-addon/manifest.json", "https://watchhub.strem.io/manifest.json", "https://a.example/old/stremio/v1"]), ["https://v3-cinemeta.strem.io/manifest.json"])
assert.equal(resourceUrl("https://a.example/manifest.json?k=1", "catalog", "movie", "top", [["search", "a b"], ["skip", "3"]]), "https://a.example/catalog/movie/top/search=a%20b&skip=3.json?k=1")
assert.deepEqual([runtime("96 min"), runtime("1h 30min"), runtime("95"), runtime("")], [5760, 5400, 5700, undefined])

const film = readMeta(load("fixtures/cinemeta_meta_movie.json").meta)!
const item = itemOf("s", film, "Popular")!
assert.equal(item.id, "s|movie|movie/tt0063350")
assert.ok(item.logo && item.backdrop && item.dur && item.imdb === "tt0063350" && item.year === "1968")
const show = readMeta(load("fixtures/cinemeta_meta_series.json").meta)!
const eps = episodesOf("s", show, "2026-12-27")
assert.equal(eps[0].item.id, `s|ep|series/${eps[0].id}`)
assert.equal(eps[0].item.series, "s|series|series/tt0944947")
assert.match(eps[0].item.name, / S1E1$/)
assert.equal(eps[eps.length - 1].season, 0, "the specials last")
assert.equal(episodesOf("s", show, "2011-04-20").filter((e) => e.season === 1).length, 1, "what has not aired is left out")

/* ---------- streams ---------- */
const streams = (load("fixtures/direct_stream_movie.json").streams as unknown[]).map((s) => readStream(s)!)
const out = nothingLeft()
const found = sift([...streams, readStream({ infoHash: "0".repeat(40) })!, readStream({ url: "http://127.0.0.1:11470/a" })!, readStream({ ytId: "x" })!], 0, "Direct", out)
assert.ok(found.length && found.every((f) => !f.stream.headers))
assert.deepEqual([out.torrents, out.headers > 0, out.others > 0], [1, true, true])
const none = { hevc: false, av1: false, ac3: false, eac3: false, dts: false, mkv: false }
const named = (name: string) => ({ stream: readStream({ name, url: "https://a.example/v" })!, url: "https://a.example/v", addon: 0, from: "A" })
assert.deepEqual(sortStreams(["4K AV1", "HEVC DTS", "plain", "AAC DDP"].map(named), none).map((f) => f.stream.name), ["plain", "AAC DDP", "4K AV1", "HEVC DTS"])
// torrents, with tv/crates/leen-stremio/src/torrent.rs's cases
const HASH = "11ea02584fa6351956f35671962ab46354d99060"
const torrent = (v: object) => torrentOf(readStream(v)!)
assert.equal(torrentLink(torrent({ infoHash: HASH.toUpperCase(), fileIdx: 2 })!, "http://s:11470"), `http://s:11470/${HASH}/2`)
assert.equal(torrentLink(torrent({ infoHash: HASH, sources: ["tracker:udp://a:1/announce", "udp://b:2", `dht:${HASH}`] })!, "http://s"),
  `http://s/${HASH}/-1?tr=dht%3A${HASH}&tr=tracker%3Audp%3A%2F%2Fa%3A1%2Fannounce&tr=tracker%3Audp%3A%2F%2Fb%3A2`)
assert.equal(torrent({ infoHash: "00" }), undefined)
for (const [typed, url] of [["127.0.0.1:11470", "http://127.0.0.1:11470"], [" localhost:11470/ ", "http://localhost:11470"], ["https://box.example/stremio/", "https://box.example/stremio"]]) assert.equal(serverUrl(typed), url)
for (const typed of ["", "ftp://a", "http://a/?x=1", "a b"]) assert.throws(() => serverUrl(typed), typed)
{
  const SERVER = "http://127.0.0.1:11470", none = { hevc: false, av1: false, ac3: false, eac3: false, dts: false, mkv: false }
  const left = nothingLeft()
  const list = sift([{ infoHash: HASH, name: "4K" }, { infoHash: HASH, name: "1080p" }, { url: `${SERVER}/x` }, { url: "https://a.example/b" }].map((v) => readStream(v)!), 0, "A", left, SERVER)
  assert.deepEqual([list.length, left.torrents, left.others], [4, 0, 0])
  assert.deepEqual(sortStreams(list, none).map((f) => f.stream.name ?? f.url), [`${SERVER}/x`, "https://a.example/b", "1080p", "4K"])
}
assert.deepEqual(shown({ ...named("x"), stream: readStream({ name: "Comet\n4K", description: "F.mkv\n\u{1F4BE} 8.2 GB  \u2699\uFE0F site" })! }), { title: "Comet · 4K", detail: "F.mkv · site", from: "A", quality: "4K", tags: [], size: "8.2 GB" })
// a torrent listing read into its parts, as tv/crates/leen-stremio/src/streams.rs reads it
{
  const torrentio = readStream({ name: "Torrentio\n1080p HDR", title: "Show S01E01 1080p BluRay HDR TrueHD7 1 Atmos H265-x\n\u{1F464} 74 \u{1F4BE} 4.7 GB \u2699\uFE0F EXT\n\u{1F1EC}\u{1F1E7} / \u{1F1F7}\u{1F1FA}", behaviorHints: { filename: "Show.S01E01.mkv" } })!
  const x = shown({ stream: torrentio, url: "https://a.example/x", addon: 0, from: "A" })
  assert.deepEqual([x.quality, x.tags, x.size, x.seeders, x.detail], ["1080p", ["HDR", "BluRay", "H.265", "Atmos", "TrueHD"], "4.7 GB", 74, "Show.S01E01.mkv · EXT · EN RU"])
  const of = (title: string) => ({ stream: readStream({ title })!, url: "https://a.example/x", addon: 0, from: "A", torrent: { hash: "0".repeat(40), sources: [] } })
  const order = sortStreams(["Film HDCAM \u{1F464} 90", "Film 1080p \u{1F464} 0", "Film 2160p \u{1F464} 50", "Film 1080p \u{1F464} 3"].map(of), { hevc: true, av1: true, ac3: true, eac3: true, dts: true, mkv: true })
  assert.deepEqual(order.map((f) => f.stream.title!.replace(/.*\u{1F464} /u, "")), ["3", "50", "0", "90"])
  assert.ok(!shown(of("Cam 2018 1080p WEB-DL")).tags.includes("CAM"))
  // speaker layouts are told from sizes, and picked formats narrow a list (the TV's `FILTERS`)
  for (const [name, is] of [["Film.2160p.DDP5.1.H.265", "5.1"], ["Film TrueHD 7.1 Atmos 5.1", "7.1"], ["Film.Atmos.7.1.mkv", "7.1"], ["Film.H.265.5.1-GRP", "5.1"], ["Film 5.1 GB", undefined], ["Film 17.1 25.10", undefined], ["Film 7.1GB x265 AAC", undefined]] as const)
    assert.equal(shown(of(name)).tags.find((x) => x === "5.1" || x === "7.1"), is, name)
  const formats = [["H.265", "HDR", "Atmos", "7.1"], ["H.264", "AAC"], ["H.265", "DD+", "5.1"]]
  const leftBy = (...picked: string[]) => formats.flatMap((tags, i) => (passesTags(tags, formats, picked) ? [i] : []))
  assert.deepEqual([leftBy(), leftBy("H.265"), leftBy("H.265", "H.264"), leftBy("H.265", "DD+"), leftBy("H.264", "Atmos"), leftBy("AV1")], [[0, 1, 2], [0, 2], [0, 1, 2], [2], [], [0, 1, 2]])
}

/* ---------- the library, by the TV's cases ---------- */
const NOW = 1_798_243_200_000, HOUR = 3_600_000
const ep = (s: number, e: number, day: string) => ({ id: `tt1:${s}:${e}`, season: s, episode: e, released: `${day}T00:00:00.000Z` })
const m: Meta = readMeta({ id: "tt1", type: "series", name: "Show", videos: [ep(0, 1, "2020-01-01"), ep(1, 1, "2020-01-02"), ep(1, 2, "2020-01-03"), ep(2, 1, "2021-01-01"), ep(2, 2, "2099-01-01")] })!
const entry = (video: string, offset: number): Obj => ({ _id: "tt1", type: "series", name: "Show", removed: false, temp: false, _mtime: "2026-01-01T00:00:00.000Z", theirs: [1, 2], state: { video_id: video, timeOffset: offset, duration: HOUR, timeWatched: 0, overallTimeWatched: 5, timesWatched: 0, flaggedWatched: 0, noNotif: true } })
const st = (o: Obj) => o.state as Record<string, unknown>
const seen = async (o: Obj, id: string) => { const w = (await readWatched(st(o).watched as string | undefined, watchOrder(m.videos as Video[])))!; return w.seen[w.ids.indexOf(id)] }
const spot = (video: string, pos: number, done: number) => ({ video, pos, dur: HOUR, played: done })
{
  const o = entry("tt1:1:1", 1000)
  await played(o, spot("tt1:1:1", 60_000, 59_000), m, NOW)
  assert.deepEqual([st(o).timeOffset, st(o).timeWatched, st(o).overallTimeWatched, st(o).noNotif, o.theirs], [60_000, 59_000, 59_005, true, [1, 2]])
  assert.equal(st(o).lastWatched, "2026-12-26T00:00:00.000Z")
  await played(o, spot("tt1:1:1", HOUR - 1, 0), m, NOW)
  assert.ok(!(await seen(o, "tt1:1:1")), "seen by what was played, not by where it is")
  await played(o, spot("tt1:1:1", HOUR - 1, HOUR * 0.7), m, NOW)
  assert.ok((await seen(o, "tt1:1:1")) && !(await seen(o, "tt1:1:2")))
  await played(o, spot("tt1:1:1", HOUR - 1, HOUR), m, NOW)
  assert.equal(st(o).timesWatched, 1, "counted once")
  await played(o, spot("tt1:1:2", 0, 0), m, NOW)
  assert.deepEqual([st(o).video_id, st(o).timeWatched, st(o).flaggedWatched, st(o).timeOffset], ["tt1:1:2", 0, 0, 1])
}
{
  const o = newEntry({ type: "movie", id: "tt2", video: "tt2", name: "Film" }, undefined, NOW)
  await played(o, spot("tt2", 5000, 5000), undefined, NOW)
  const t = readTitle(o)!
  assert.ok(!t.kept && t.goingOn, "watched without being kept is only remembered")
  assert.throws(() => newEntry({ type: "series", id: "tt3", video: "tt3:1:1" }, undefined, NOW), "it would have no name")
}
for (const [video, pos, want] of [["tt1:1:1", HOUR / 2, ["tt1:1:1", HOUR / 2]], ["tt1:1:1", HOUR * 0.95, ["tt1:1:2", 1]], ["tt1:1:2", HOUR * 0.95, ["tt1:2:1", 1]], ["tt1:2:1", HOUR * 0.95, ["tt1:2:1", 0]]] as const) {
  const o = entry(video, pos)
  left(o, m, NOW)
  assert.deepEqual([st(o).video_id, st(o).timeOffset], want, `${video} at ${pos}`)
}
{
  const o = entry("tt1:1:1", 9000)
  assert.ok(await markVideos(o, ["tt1:1:1", "tt1:1:2"], true, m, NOW))
  assert.ok((await seen(o, "tt1:1:1")) && (await seen(o, "tt1:1:2")) && !(await seen(o, "tt1:2:1")))
  assert.deepEqual([st(o).video_id, st(o).timeOffset, st(o).lastWatched], ["tt1:2:1", 1, "2020-01-03T00:00:00.000Z"])
  assert.ok(await markVideos(o, ["tt1:1:2"], false, m, NOW))
  assert.ok((await seen(o, "tt1:1:1")) && !(await seen(o, "tt1:1:2")))
  assert.ok(await markVideos(o, ["tt1:2:1"], true, m, NOW))
  assert.equal(st(o).timeOffset, 0, "nothing is left")
}
{
  const o = entry("tt1:1:1", 9000)
  st(o).watched = await packWatched({ ids: ["gone:1"], seen: [true] })
  const was = JSON.stringify(o)
  assert.ok(!(await markVideos(o, ["tt1:1:1"], true, m, NOW)))
  assert.equal(JSON.stringify(o), was, "what does not fit the list is never written")
  markTitle(o, true, NOW)
  assert.equal(st(o).timesWatched, 1)
  const w = new Watching("v", 0, 0)
  w.moved(10_000, 10_000); w.moved(HOUR, 11_000); w.moved(5000, 21_000)
  assert.deepEqual([w.played, w.pos], [12_000, 5000], "a jump is not watching")
}

/* ---------- a whole source against a mock of the addons and the account ---------- */
const KEY = "key=SECRET"
const routes: Record<string, string> = {
  "/cinemeta/manifest.json": "cinemeta_manifest", "/cinemeta/catalog/movie/top.json": "cinemeta_catalog_movie_top", "/cinemeta/catalog/movie/top/skip=3.json": "cinemeta_catalog_movie_top_skip",
  "/cinemeta/catalog/series/top.json": "cinemeta_catalog_series_top", "/cinemeta/catalog/movie/top/search=night%20of%20the%20living.json": "cinemeta_search_movie",
  "/cinemeta/meta/movie/tt0063350.json": "cinemeta_meta_movie", "/cinemeta/meta/series/tt0944947.json": "cinemeta_meta_series",
  [`/${KEY}/direct/manifest.json`]: "direct_manifest", [`/${KEY}/direct/stream/movie/tt0063350.json`]: "direct_stream_movie",
}
const library = new Map<string, Obj>()
const asked: string[] = []
const env: Env = {
  via: (u) => u, api: "https://api.test", link: "https://link.test", now: () => NOW,
  fetch: async (url, init) => {
    const u = new URL(url), body = init?.body ? JSON.parse(String(init.body)) : undefined
    asked.push(u.pathname)
    const ok = (v: unknown) => new Response(JSON.stringify(v))
    if (u.host === "link.test") return ok(u.pathname.endsWith("create") ? { result: { code: "AB-12", link: "https://link.test/x" } } : u.searchParams.get("code") === "AB12" ? { result: { authKey: "AUTH" } } : { error: { code: 101, message: "Invalid or expired token" } })
    if (u.host === "api.test") {
      const method = u.pathname.slice("/api/".length)
      if (body.authKey !== "AUTH") return ok({ error: { code: 1, message: "Session does not exist" } })
      if (method === "getUser") return ok({ result: { _id: "u1", email: "me@example.com" } })
      if (method === "addonCollectionGet") return ok({ result: { addons: [{ transportUrl: "https://a.test/cinemeta/manifest.json" }, { transportUrl: "http://127.0.0.1:11470/local-addon/manifest.json" }] } })
      if (method === "datastoreGet") return ok({ result: [...library.values()].filter((o) => body.all || body.ids.includes(o._id)) })
      if (method === "datastoreMeta") return ok({ result: [...library.values()].map((o) => [o._id, Date.parse(String(o._mtime))]) })
      if (method === "datastorePut") { for (const o of body.changes) library.set(o._id, o); return ok({ result: { success: true } }) }
    }
    const file = routes[u.pathname]
    return file ? ok(load(`fixtures/${file}.json`)) : new Response("{}", { status: 404 })
  },
}
const link = await newLink(env)
assert.equal(await approved(env, link), "AUTH")
assert.equal(await approved(env, { ...link, code: "nope" }), null)
const login = await signIn(env, "AUTH")
assert.equal(login.email, "me@example.com")

library.set("tt0063350", { _id: "tt0063350", type: "movie", name: "Night of the Living Dead", removed: false, _mtime: "2026-12-01T00:00:00.000Z", state: { timeOffset: 600_000, duration: 5_760_000, lastWatched: "2026-12-01T00:00:00.000Z" } })
const source: Source = { id: "s", name: "Stremio", type: "stremio", login, addons: [`https://a.test/${KEY}/direct/manifest.json`] }
const s = new Stremio(source, env)
assert.deepEqual(await s.connect(), [])
assert.deepEqual(s.accountAddons, ["https://a.test/cinemeta/manifest.json"], "Stremio's own server's addon is left out")
const list = await s.items(["s|series|series/tt0944947"], () => {})
const movie = list.find((i) => i.id === "s|movie|movie/tt0063350")!
assert.equal(movie.group, "Library", "the library is the first category")
assert.equal(new Set(list.map((i) => i.id)).size, list.length, "each title once")
assert.ok(list.some((i) => i.id === "s|series|series/tt0944947"), "a favorite resolves")
assert.ok(list.some((i) => i.group === "Popular" || i.cats?.includes("Popular")))
assert.deepEqual(s.watches(), [{ id: movie.id, pos: 600, dur: 5760, t: Date.parse("2026-12-01T00:00:00.000Z") }])
assert.ok((await s.search("night of the living")).some((i) => i.id === movie.id))
const picks = await s.streams(movie, none)
assert.ok(picks.list.length && picks.left.headers === 1)
assert.equal(s.inLibrary(movie), true)

// watching writes the entry, keeping what it does not know
library.get("tt0063350")!.theirs = 1
await s.report(movie, { type: "start", pos: 600_000, dur: 5_760_000 })
await s.report(movie, { type: "stop", pos: 700_000, dur: 5_760_000 })
assert.deepEqual([st(library.get("tt0063350")!).timeOffset, library.get("tt0063350")!.theirs], [700_000, 1])
await s.setInLibrary(movie, false)
assert.equal(library.get("tt0063350")!.removed, true)

// a show: its page knows what was watched, marking moves it on
const series = list.find((i) => i.id === "s|series|series/tt0944947")!
const detail = await s.detail(series)
await s.markWatched(detail.episodes.slice(0, 2).map((e) => e.item), true)
const after = await s.detail(series)
assert.deepEqual(after.watches.map((w) => w.id), detail.episodes.slice(0, 2).map((e) => e.item.id))

// an ended sign-in is noticed, the addons keep working
const gone = new Stremio({ ...source, login: { ...login, authKey: "OLD", addons: ["https://a.test/cinemeta/manifest.json"] } }, env)
await gone.connect()
assert.ok(gone.ended && !gone.signedIn && gone.addons.length === 2)
await assert.rejects(() => new Stremio({ id: "x", name: "x", type: "stremio", addons: [`https://a.test/${KEY}/nothing/manifest.json`] }, env).connect(), (e: Error) => !e.message.includes("SECRET"), "an address is never in an error")

console.log("stremio: ok")
