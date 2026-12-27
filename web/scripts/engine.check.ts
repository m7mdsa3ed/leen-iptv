// node scripts/engine.check.ts - player engine decisions (src/player/engine-pure.ts)
import assert from "node:assert/strict"
import { bustUrl, engineToLoad, failAction, fileAction, fileUrl, hlsAction, isHlsUrl, joinAction, mpegtsAction, nativeAction, pickEngine } from "../src/player/engine-pure.ts"

// engine choice: playlists -> hls.js, live TS -> mpegts.js, files -> native; a failed native URL retried through hls.js
assert.equal(isHlsUrl("http://x/live/a/b/1.m3u8"), true)
assert.equal(isHlsUrl("http://x/play?id=1&output=m3u8"), true)
assert.equal(isHlsUrl("http://x/movie/a/b/1.mp4"), false)
const has = { hls: true, mpegts: true }
assert.equal(pickEngine({ raw: "http://x/1.m3u8", live: true, viaHls: false, ...has }), "hls")
assert.equal(pickEngine({ raw: "http://x/1.ts", live: true, viaHls: false, ...has }), "mpegts")
assert.equal(pickEngine({ raw: "http://x/1.mp4", live: false, viaHls: false, ...has }), "native")
assert.equal(pickEngine({ raw: "http://x/1.mp4", live: false, viaHls: true, ...has }), "hls")
assert.equal(pickEngine({ raw: "http://x/1.m3u8", live: false, viaHls: false, hls: false, mpegts: true }), "native") // Safari-like: native HLS

// only the script the pick needs is loaded; the choice is the same as with both loaded
const hlsLive = { raw: "http://x/1.m3u8", live: true, viaHls: false }, tsLive = { raw: "http://x/1.ts", live: true, viaHls: false }, mp4 = { raw: "http://x/1.mp4", live: false, viaHls: false }
assert.equal(engineToLoad(hlsLive, {}), "hls")
assert.equal(engineToLoad(tsLive, {}), "mpegts")
assert.equal(engineToLoad(mp4, {}), null) // native VOD loads nothing
assert.equal(engineToLoad({ ...mp4, viaHls: true }, {}), "hls") // native failed: hls.js loaded lazily
assert.equal(engineToLoad(hlsLive, { hls: true }), null)
assert.equal(engineToLoad(hlsLive, { hls: false }), "mpegts") // hls.js unsupported: live falls to mpegts.js, as before
assert.equal(engineToLoad(hlsLive, { hls: false, mpegts: true }), null)
assert.equal(engineToLoad(tsLive, { hls: true }), "mpegts")
assert.equal(engineToLoad(tsLive, { mpegts: false }), null) // -> native
for (const o of [hlsLive, tsLive, mp4, { ...mp4, viaHls: true }]) for (const h of [true, false]) for (const m of [true, false]) {
  const both = pickEngine({ ...o, hls: h, mpegts: m })
  // load step by step, then pick with what is loaded (a missing script = unsupported, as engine.ts does)
  const has: { hls?: boolean; mpegts?: boolean } = {}
  for (let k = engineToLoad(o, has); k; k = engineToLoad(o, has)) has[k] = k === "hls" ? h : m
  assert.equal(pickEngine({ ...o, hls: !!has.hls, mpegts: !!has.mpegts }), both)
}

// a live playlist our proxy joins into one TS stream -> mpegts.js; without mpegts.js, hls.js as before
const joined = { ...hlsLive, join: true }
assert.equal(pickEngine({ ...joined, ...has }), "mpegts")
assert.equal(pickEngine({ ...joined, hls: true, mpegts: false }), "hls")
assert.equal(engineToLoad(joined, {}), "mpegts")
assert.equal(engineToLoad(joined, { mpegts: false }), "hls")
assert.equal(engineToLoad(joined, { mpegts: true }), null)
// it failed before the first picture -> hls.js (for good when the server says it cannot be joined); later it is a dropped connection
assert.deepEqual(joinAction(415, false), { do: "hls", never: true })
assert.deepEqual(joinAction(403, false), { do: "hls", never: false })
assert.deepEqual(joinAction(undefined, false), { do: "hls", never: false })
assert.deepEqual(joinAction(undefined, true), { do: "retry" })

// hls.js: direct manifest unreachable -> proxy once; network/media errors recover 3 times; 4xx fails at once
const net = { type: "network" as const }
assert.deepEqual(hlsAction(net, { tries: 0, direct: true, parsed: false }), { do: "proxy" })
assert.deepEqual(hlsAction(net, { tries: 0, direct: true, parsed: true }), { do: "restart" })
assert.deepEqual(hlsAction(net, { tries: 2, direct: false, parsed: true }), { do: "restart" })
assert.deepEqual(hlsAction(net, { tries: 3, direct: false, parsed: true }), { do: "fail", fail: { why: "cors", account: true } })
assert.deepEqual(hlsAction({ type: "media" }, { tries: 0, direct: false, parsed: true }), { do: "recover" })
assert.deepEqual(hlsAction({ type: "media" }, { tries: 3, direct: false, parsed: true }), { do: "fail", fail: { why: "decode", account: true } })
assert.deepEqual(hlsAction({ type: "network", code: 404 }, { tries: 0, direct: true, parsed: false }), { do: "fail", fail: { why: "http", code: 404, account: true } })
assert.deepEqual(hlsAction({ type: "network", code: 403, blocked: "cdn.example" }, { tries: 0, direct: false, parsed: true }), { do: "fail", fail: { why: "blocked", host: "cdn.example", account: false } })

// 502/503/504 = the gateway: restarted like a network error once a manifest was read; an unread manifest fails here and failAction re-attaches it
const read = { direct: false, parsed: true }
assert.deepEqual(hlsAction({ type: "network", code: 502 }, { ...read, tries: 0 }), { do: "restart" })
assert.deepEqual(hlsAction({ type: "network", code: 503 }, { ...read, tries: 2 }), { do: "restart" })
assert.deepEqual(hlsAction({ type: "network", code: 504 }, { ...read, tries: 3 }), { do: "fail", fail: { why: "http", code: 504, account: true } })
assert.deepEqual(hlsAction({ type: "network", code: 502 }, { tries: 0, direct: true, parsed: false }), { do: "fail", fail: { why: "http", code: 502, account: true } }) // not "proxy": the server answered
assert.deepEqual(failAction({ why: "http", code: 502, account: true }, 0), { do: "retry", ms: 2000 })
assert.deepEqual(hlsAction({ type: "network", code: 500 }, { ...read, tries: 0 }), { do: "fail", fail: { why: "http", code: 500, account: true } })

// a retry busts the raw URL, also inside a proxy URL
assert.equal(bustUrl("http://x/series/u/p/1.m3u8", "http://x/series/u/p/1.m3u8", 7), "http://x/series/u/p/1.m3u8?_=7")
assert.equal(bustUrl("http://x/play?id=1", "http://x/play?id=1", 7), "http://x/play?id=1&_=7")
assert.equal(bustUrl(`/p?url=${encodeURIComponent("http://x/1.m3u8")}`, "http://x/1.m3u8", 7), `/p?url=${encodeURIComponent("http://x/1.m3u8?_=7")}`)
assert.equal(bustUrl("https://px.example/?u=http://x/1.ts", "http://x/1.ts", 7), "https://px.example/?u=http://x/1.ts?_=7")

assert.equal(bustUrl(`/p?url=${encodeURIComponent("http://x/1.m3u8")}&join=1`, "http://x/1.m3u8", 7), `/p?url=${encodeURIComponent("http://x/1.m3u8?_=7")}&join=1`)

// mpegts.js: growing retries, HTTP errors final
assert.deepEqual(mpegtsAction(undefined, 0), { do: "retry", ms: 1000 })
assert.deepEqual(mpegtsAction(undefined, 2), { do: "retry", ms: 3000 })
assert.deepEqual(mpegtsAction(undefined, 3), { do: "fail", fail: { why: "offline", account: true } })
assert.deepEqual(mpegtsAction(502, 0), { do: "fail", fail: { why: "http", code: 502, account: true } })

// native: media-server file -> transcoder; VOD gets one hls.js try; else the media error code
const base = { fallback: false, live: false, usedHls: false, triedHls: false, hlsOk: true }
assert.deepEqual(nativeAction({ ...base, fallback: true }), { do: "fallback" })
assert.deepEqual(nativeAction(base), { do: "hls" })
assert.deepEqual(nativeAction({ ...base, triedHls: true, code: 4 }), { do: "fail", fail: { why: "format", account: true } })
assert.deepEqual(nativeAction({ ...base, live: true, code: 3 }), { do: "fail", fail: { why: "corrupt", account: true } })
assert.deepEqual(nativeAction({ ...base, usedHls: true }), { do: "fail", fail: { why: "cannot", account: true } })

// hls.js gave up on an Xtream VOD playlist: the same id as .mp4 through the <video>, once; not live, not a 4xx refusal, not a Cloudflare block
assert.equal(fileUrl("http://x/series/u/p/866009.m3u8"), "http://x/series/u/p/866009.mp4")
assert.equal(fileUrl("http://x/movie/u/p/12.m3u8?t=1"), "http://x/movie/u/p/12.mp4?t=1")
assert.equal(fileUrl("http://x/live/u/p/1.m3u8"), null)
assert.equal(fileUrl("http://x/series/u/p/1.mp4"), null)
assert.equal(fileUrl("http://plex/video/:/transcode/universal/start.m3u8"), null)
const vod = { live: false, canFile: true }
assert.equal(fileAction({ why: "decode", account: true }, vod), true)
assert.equal(fileAction({ why: "cors", account: true }, vod), true)
assert.equal(fileAction({ why: "http", code: 502, account: true }, vod), true)
assert.equal(fileAction({ why: "http", code: 403, account: true }, vod), false)
assert.equal(fileAction({ why: "http", code: 404, account: true }, vod), false)
assert.equal(fileAction({ why: "blocked", host: "x", account: false }, vod), false)
assert.equal(fileAction({ why: "decode", account: true }, { live: true, canFile: true }), false)
assert.equal(fileAction({ why: "decode", account: true }, { live: false, canFile: false }), false) // already on the file
assert.deepEqual(nativeAction({ ...base, triedHls: true, code: 4 }), { do: "fail", fail: { why: "format", account: true } }) // the file failed too: no hls.js round trip

// a refused stream right after a switch is retried (the provider still counts the old connection); a missing title or a Cloudflare block is not
assert.deepEqual(failAction({ why: "http", code: 403, account: true }, 0), { do: "retry", ms: 2000 })
assert.deepEqual(failAction({ why: "cannot", account: true }, 1), { do: "retry", ms: 4000 })
assert.deepEqual(failAction({ why: "http", code: 403, account: true }, 2), { do: "fail" })
assert.deepEqual(failAction({ why: "http", code: 404, account: true }, 0), { do: "fail" })
assert.deepEqual(failAction({ why: "blocked", host: "x", account: false }, 0), { do: "fail" })

console.log("engine ok")
