// node scripts/join.check.ts - live HLS joined into one TS stream (server/hls-join.mjs), against a fake panel on this machine
import assert from "node:assert/strict"
import http from "node:http"
import type { AddressInfo } from "node:net"
// @ts-ignore plain .mjs without types
import { joinHls, parsePlaylist, Unjoinable } from "../server/hls-join.mjs"
// @ts-ignore plain .mjs without types
import { proxyHandler } from "../server/proxy-core.mjs"

// ---- playlists
const M = "#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:120\n"
assert.deepEqual(parsePlaylist(M + "#EXTINF:5.0,\nseg120.ts\r\n#EXTINF:5,\n/abs/seg121.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:4.5,\nhttp://other/seg122.ts?t=1\n", "http://h/a/x.m3u8"), {
  target: 5,
  segments: [{ seq: 120, url: "http://h/a/seg120.ts", cut: false }, { seq: 121, url: "http://h/abs/seg121.ts", cut: false }, { seq: 122, url: "http://other/seg122.ts?t=1", cut: true }],
})
assert.deepEqual(parsePlaylist("\uFEFF#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nlow/i.m3u8\n", "http://h/a/m.m3u8"), { variant: "http://h/a/low/i.m3u8" })
assert.equal(parsePlaylist(M + "#EXT-X-KEY:METHOD=NONE\n#EXTINF:4,\na.ts\n", "http://h/").segments.length, 1)
const seg = "#EXTINF:4,\na.ts\n"
for (const [why, text] of [
  ["encrypted", M + '#EXT-X-KEY:METHOD=AES-128,URI="k"\n' + seg],
  ["fMP4", M + '#EXT-X-MAP:URI="init.mp4"\n' + seg],
  ["byte ranges", M + "#EXT-X-BYTERANGE:10@0\n" + seg],
  ["not live", M + seg + "#EXT-X-ENDLIST\n"],
  ["several qualities", "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\na.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2\nb.m3u8\n"],
  ["separate audio or subtitles", '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="a.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1,AUDIO="a"\nv.m3u8\n'],
  ["not a playlist", "<html>blocked</html>"],
]) assert.throws(() => parsePlaylist(text, "http://h/"), (e: Error) => e instanceof Unjoinable && e.message === why, why)

// ---- the stream: a panel that redirects every playlist request to a new session, and moves on one segment per refresh
const ts = (n: number, packets = 40) => { const b = Buffer.alloc(188 * packets, n); for (let i = 0; i < b.length; i += 188) b[i] = 0x47; return b }
type Panel = { first: number; window: number; sessions: number; asked: string[]; body: (n: number) => Buffer; text?: string; tags: (n: number) => string; flaky: Set<number>; missing: Set<number>; slow: boolean; closed: number }
const fresh = (o: Partial<Panel> = {}): Panel => ({ first: 100, window: 6, sessions: 0, asked: [], body: (n) => ts(n), tags: () => "", flaky: new Set(), missing: new Set(), slow: false, closed: 0, ...o })
let P = fresh()
const panel = http.createServer((q, r) => {
  const u = q.url!
  P.asked.push(u)
  if (u.startsWith("/live/refused")) return r.writeHead(403).end("no")
  if (u.startsWith("/live/")) return r.writeHead(302, { location: `/s/${++P.sessions}.m3u8` }).end()
  if (u.startsWith("/s/")) {
    const list = Array.from({ length: P.window }, (_, i) => P.first + i)
    r.end(P.text ?? `#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:${P.first}\n${list.map((n) => `${P.tags(n)}#EXTINF:2,\n/seg/${n}\n`).join("")}`)
    P.first++
    return
  }
  const n = Number(u.split("/").pop())
  if (P.missing.has(n) || P.flaky.delete(n)) return r.writeHead(500).end()
  const b = P.body(n)
  if (!P.slow) return r.end(b)
  r.write(b.subarray(0, 188 * 10)) // the rest of the segment never comes
  r.on("close", () => { P.closed++ })
})
let ended = 0
const front = http.createServer((q, r) => {
  const c = new AbortController()
  r.on("close", () => c.abort())
  const url = `http://127.0.0.1:${(panel.address() as AddressInfo).port}${q.url}`
  joinHls({ res: r, url, guard: async () => {}, signal: c.signal }).then(() => { ended++; r.end() }, (e: Error & { status?: number }) => {
    if (r.headersSent) return r.destroy()
    r.writeHead(e instanceof Unjoinable ? 415 : e.status ?? 502).end(e.message)
  })
})
const proxy = http.createServer((q, r) => { if (!proxyHandler(q, r)) r.writeHead(404).end() })
const vercel = http.createServer((q, r) => { if (!proxyHandler(q, r, { join: false })) r.writeHead(404).end() })
const at = async (s: http.Server) => { await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok)); return `http://127.0.0.1:${(s.address() as AddressInfo).port}` }
await at(panel)
const F = await at(front), PX = await at(proxy), V = await at(vercel)

/** Reads `bytes` of the stream, then leaves. */
const take = async (path: string, bytes: number) => {
  const c = new AbortController(), r = await fetch(F + path, { signal: c.signal })
  assert.equal(r.status, 200, path)
  assert.equal(r.headers.get("content-type"), "video/mp2t")
  const got: Uint8Array[] = []
  let n = 0
  for await (const x of r.body!) { got.push(x); if ((n += x.length) >= bytes) break }
  c.abort()
  return Buffer.concat(got)
}
const answer = async (path: string) => { const r = await fetch(F + path); return [r.status, await r.text()] }
const segs = (...n: number[]) => Buffer.concat(n.map((x) => ts(x)))

// starts three behind the edge, follows the live playlist, sends each segment once and in order, and opens ONE session on the panel
assert.deepEqual(await take("/live/a.m3u8", 188 * 40 * 5), segs(103, 104, 105, 106, 107))
assert.equal(P.sessions, 1)
assert.deepEqual(P.asked.filter((x) => x.startsWith("/s/")).map((x) => x), ["/s/1.m3u8", "/s/1.m3u8", "/s/1.m3u8"])

// the first bytes arrive while the segment is still downloading (hls.js would wait for all of it), and leaving closes the panel's connection
P = fresh({ slow: true })
assert.equal((await take("/live/a.m3u8", 188 * 10)).length, 188 * 10)
await new Promise((ok) => setTimeout(ok, 200))
assert.equal(P.closed, 1)

// a segment that fails once is asked again; one that stays missing cuts the stream instead of leaving a hole
P = fresh({ flaky: new Set([104]) })
assert.deepEqual(await take("/live/a.m3u8", 188 * 40 * 3), segs(103, 104, 105))
P = fresh({ missing: new Set([104]) })
await assert.rejects(take("/live/a.m3u8", 188 * 40 * 3))

// whole packets only
P = fresh({ body: (n) => Buffer.concat([ts(n), Buffer.from([0x47, 1, 2])]) })
assert.deepEqual(await take("/live/a.m3u8", 188 * 40 * 3), segs(103, 104, 105))

// a timestamp cut later on ends the stream there; inside the first three segments it cannot be joined
P = fresh({ tags: (n) => (n === 106 ? "#EXT-X-DISCONTINUITY\n" : "") })
ended = 0
assert.deepEqual(await take("/live/a.m3u8", 1e9), segs(103, 104, 105))
assert.equal(ended, 1)
P = fresh({ tags: (n) => (n === 105 ? "#EXT-X-DISCONTINUITY\n" : "") })
assert.deepEqual(await answer("/live/a.m3u8"), [415, "timestamp cut"])

// what hls.js has to play is refused before any video; a refusal by the panel keeps its status
P = fresh({ text: M + '#EXT-X-KEY:METHOD=AES-128,URI="k"\n' + seg })
assert.deepEqual(await answer("/live/a.m3u8"), [415, "encrypted"])
P = fresh({ text: M + '#EXT-X-MAP:URI="i.mp4"\n' + seg })
assert.deepEqual(await answer("/live/a.m3u8"), [415, "fMP4"])
P = fresh({ body: () => Buffer.alloc(4000, 0xff) }) // e.g. raw AAC
assert.deepEqual(await answer("/live/a.m3u8"), [415, "segments are not MPEG-TS"])
P = fresh({ window: 0 })
assert.equal((await answer("/live/a.m3u8"))[0], 502)
P = fresh()
assert.equal((await answer("/live/refused.m3u8"))[0], 403)

// ---- /p: announced in the startup probe, off on Vercel, same address guard as the plain proxy
const probe = async (b: string) => { const r = await fetch(b + "/p"); return [r.status, await r.text(), r.headers.get("x-leen-join")] }
assert.deepEqual(await probe(PX), [400, "bad url", "1"])
assert.deepEqual(await probe(V), [400, "bad url", null])
P = fresh()
assert.equal((await fetch(`${PX}/p?url=${encodeURIComponent(`http://127.0.0.1:${(panel.address() as AddressInfo).port}/live/a.m3u8`)}&join=1`)).status, 403)
assert.equal(P.asked.length, 0)

for (const s of [panel, front, proxy, vercel]) { s.closeAllConnections(); s.close() }
console.log("join ok")
