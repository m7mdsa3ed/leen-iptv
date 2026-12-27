// Live HLS -> one continuous MPEG-TS response (/p?url=<playlist>&join=1), so a channel starts like it does in the TV app: the first
// picture needs the first bytes of a segment, not a whole one, and the browser makes one request instead of one per playlist and segment.
// A port of ../tv/crates/leen/src/player/hls_proxy.rs, with two differences the browser needs:
// - What cannot be joined (Unjoinable) is answered 415 before any video, and the player opens the playlist with hls.js instead: encrypted or fMP4
//   segments, timestamp cuts, several qualities (hls.js adapts between them), separate audio, finished playlists, segments that are not TS.
// - Nothing is ever skipped: over a hole mpegts.js fills the sound and closes up the picture, and they drift apart. A hole ends the
//   response, and the player opens a new one at the live edge.
import { once } from "node:events"
import { setTimeout as sleep } from "node:timers/promises"

export const EDGE = 3 // start this many segments before the live edge, as players do
const PLAYLIST_LIMIT = 4 << 20
const IDLE_MS = 20000 // an upstream that sends nothing for this long is gone
const STALL_MS = 40000 // no new segment for this long: the channel stopped
const MAX_FAILS = 3
const PACKET = 188, SYNC = 0x47

export class Unjoinable extends Error {}

/** A playlist fetched from `base`: `{ variant }` = a master with one quality, else its `segments` (absolute URLs; `cut` = the timestamps restart there). */
export function parsePlaylist(text, base) {
  const lines = text.replace(/^\uFEFF/, "").split("\n").map((l) => l.trim()).filter(Boolean)
  if (!lines[0]?.startsWith("#EXTM3U")) throw new Unjoinable("not a playlist")
  const abs = (u) => new URL(u, base).href
  const variants = new Set(), segments = []
  let seq = 0, target = 6, dur = null, cut = false, inf = false
  for (const l of lines) {
    const v = l.slice(l.indexOf(":") + 1)
    if (l.startsWith("#EXT-X-STREAM-INF:")) inf = true
    else if (l.startsWith("#EXT-X-MEDIA:")) { if (/URI="/.test(v)) throw new Unjoinable("separate audio or subtitles") }
    else if (l.startsWith("#EXT-X-MEDIA-SEQUENCE:")) seq = parseInt(v) || 0
    else if (l.startsWith("#EXT-X-TARGETDURATION:")) target = parseFloat(v) || 6
    else if (l.startsWith("#EXT-X-KEY:")) { if (!/METHOD=NONE/i.test(v)) throw new Unjoinable("encrypted") }
    else if (l.startsWith("#EXT-X-MAP")) throw new Unjoinable("fMP4")
    else if (l.startsWith("#EXT-X-BYTERANGE")) throw new Unjoinable("byte ranges")
    else if (l === "#EXT-X-ENDLIST") throw new Unjoinable("not live")
    else if (l === "#EXT-X-DISCONTINUITY") cut = true
    else if (l.startsWith("#EXTINF:")) dur = parseFloat(v) || target
    else if (!l.startsWith("#")) {
      if (inf) variants.add(abs(l))
      else if (dur !== null) { segments.push({ seq: seq++, url: abs(l), cut }); cut = false }
      inf = false; dur = null
    }
  }
  if (variants.size > 1) throw new Unjoinable("several qualities")
  return variants.size ? { variant: [...variants][0] } : { segments, target }
}

/** GET following redirects by hand (`guard` checks every hop). `body` yields Buffers and gives up on a silent upstream; the time the viewer takes to accept a chunk does not count. */
async function open(url, { headers, guard, signal }) {
  const own = new AbortController()
  let timer
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => own.abort(new Error("upstream timeout")), IDLE_MS) }
  arm()
  try {
    for (let n = 0, at = url; ; n++) {
      await guard(at)
      const up = await fetch(at, { headers, redirect: "manual", signal: AbortSignal.any([signal, own.signal]) })
      const loc = up.status >= 300 && up.status < 400 && up.headers.get("location")
      if (!loc) {
        if (!up.ok || !up.body) { own.abort(); throw Object.assign(new Error(`upstream ${up.status}`), { status: up.ok ? 502 : up.status }) }
        return { at, body: read(up.body) }
      }
      void up.body?.cancel()
      if (n >= 8) throw new Error("too many redirects")
      at = new URL(loc, at).href
      if (!/^https?:/.test(at)) throw new Error("bad redirect")
    }
  } catch (e) { clearTimeout(timer); throw e }

  async function* read(stream) {
    try {
      arm()
      for await (const c of stream) {
        clearTimeout(timer)
        yield Buffer.from(c.buffer, c.byteOffset, c.byteLength)
        arm()
      }
    } finally { clearTimeout(timer) }
  }
}

async function loadPlaylist(url, o) {
  const { at, body } = await open(url, o)
  const got = []
  let size = 0
  for await (const c of body) {
    if (!size && c[0] === SYNC) throw new Unjoinable("not a playlist") // the stream itself: it would never end
    got.push(c)
    if ((size += c.length) > PLAYLIST_LIMIT) throw new Unjoinable("not a playlist")
  }
  return { at, ...parsePlaylist(Buffer.concat(got).toString("utf8"), at) }
}

/**
 * Writes the live channel at `url` into `res` until the viewer leaves (`signal`) or it cannot go on. Resolves when the stream ended where a new one
 * should start; rejects with Unjoinable, or with an error carrying the upstream `status`. Nothing is written before the first segment proved to be TS.
 */
export async function joinHls({ res, url, headers = {}, guard, signal, cors = {} }) {
  const o = { headers, guard, signal }
  let p = await loadPlaylist(url, o)
  if (p.variant) p = await loadPlaylist(p.variant, o)
  if (p.variant) throw new Unjoinable("nested master playlist")
  const at = p.at // after the redirects: refreshing here keeps the one session the panel opened
  let queue = p.segments.slice(-EDGE)
  if (!queue.length) throw new Error("the playlist has no segments yet")
  if (queue.some((s, i) => i && s.cut)) throw new Unjoinable("timestamp cut")

  let begun = false // some of the current segment was sent
  const send = async (s) => {
    begun = false
    let tail = Buffer.alloc(0), checked = false // whole packets only: a stray byte would lose the demuxer for good
    for await (const c of (await open(s.url, o)).body) {
      const b = tail.length ? Buffer.concat([tail, c]) : c
      if (!checked) {
        if (b.length <= PACKET && b[0] === SYNC) { tail = b; continue }
        if (b[0] !== SYNC || b[PACKET] !== SYNC) throw new Unjoinable("segments are not MPEG-TS")
        checked = true
        if (!res.headersSent) res.writeHead(200, { ...cors, "content-type": "video/mp2t", "cache-control": "no-store", "x-accel-buffering": "no" })
      }
      const n = b.length - (b.length % PACKET)
      tail = b.subarray(n)
      if (!n) continue
      begun = true
      if (!res.write(b.subarray(0, n))) await once(res, "drain", { signal })
    }
    if (!checked) throw new Error("empty segment")
  }

  let last = queue[0].seq - 1, fresh = Date.now(), fails = 0
  for (;;) {
    for (const s of queue) {
      if (s.seq !== last + 1 || (s.cut && res.headersSent)) return
      for (let n = 1; ; n++) {
        try { await send(s); break } catch (e) {
          // asked again only when none of it was sent, and not for the first one: hls.js takes over sooner
          if (signal.aborted || !res.headersSent || e instanceof Unjoinable || begun || n >= MAX_FAILS) throw e
          await sleep(500 * n, undefined, { signal })
        }
      }
      last = s.seq
      fresh = Date.now()
    }
    if (Date.now() - fresh > STALL_MS) return
    await sleep(Math.min(Math.max(p.target / 2, 1), 5) * 1000, undefined, { signal })
    try { p = await loadPlaylist(at, o); fails = 0 } catch (e) {
      if (signal.aborted) throw e
      if (e instanceof Unjoinable || ++fails >= MAX_FAILS) return
      queue = []
      continue
    }
    if (p.variant) return
    const end = p.segments.at(-1)?.seq ?? last
    if (end < last - p.segments.length) return // numbering started over (the encoder restarted)
    queue = p.segments.filter((s) => s.seq > last)
  }
}
