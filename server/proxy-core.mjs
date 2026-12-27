// CORS proxy handler: /p?url=<encoded> (any method; body and x-plex-*/accept/content-type/authorization/x-api-key/range/api-key/x-user-agent headers are forwarded). Shared by `pnpm proxy` and the Vite dev/preview server.
// A GET's redirect is handed back to the browser as /p?url=<target> (providers 302 streams to other hosts that send no CORS headers,
// and to per-session token URLs that must be the ones the player keeps hitting); a POST's is followed here. HLS playlists are
// rewritten so every segment/key goes back through /p too. /p?url=<live playlist>&join=1 answers one continuous MPEG-TS stream instead
// (hls-join.mjs). Returns true when it handled the request.
import { Readable } from "node:stream"
import { lookup } from "node:dns/promises"
import { imageWidth, writeResized } from "./image.mjs"
import { joinHls, Unjoinable } from "./hls-join.mjs"

// SSRF guard: block loopback / unspecified / link-local (metadata) targets; RFC1918 stays allowed for LAN servers.
// ponytail: resolve-then-fetch, so DNS rebinding can still race it; pin the resolved IP if that matters.
const bad = (a) => {
  a = a.toLowerCase().replace(/^::ffff:/, "")
  return /^(127\.|0\.|169\.254\.)/.test(a) || a === "::1" || a === "::" || /^fe[89ab]/.test(a)
}
async function guard(href) {
  const h = new URL(href).hostname.replace(/^\[|\]$/g, "")
  const addrs = /^[\d.]+$|:/.test(h) ? [{ address: h }] : await lookup(h, { all: true })
  if (addrs.some((x) => bad(x.address))) throw new Error("blocked target")
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" }

// `join: false` = a host that cuts long responses (api/p.mjs): the player reads x-leen-join from its startup probe (src/lib/net.ts) and keeps to hls.js
export function proxyHandler(req, res, { join = true } = {}) {
  const u = new URL(req.url, "http://x")
  if (u.pathname !== "/p") return false
  if (req.method === "OPTIONS") return res.writeHead(204, CORS).end(), true
  const target = u.searchParams.get("url")
  if (!/^https?:\/\//.test(target ?? "")) return res.writeHead(400, join ? { ...CORS, "x-leen-join": "1" } : CORS).end("bad url"), true
  if (join && req.method === "GET" && u.searchParams.get("join") === "1") return joinThrough(req, res, target), true
  // GET /p?url=...&w=342: a card-sized copy of a poster (server/image.mjs). Not for streams, playlists or anything with a range.
  const width = req.method === "GET" ? imageWidth(u.searchParams.get("w")) : undefined
  if (width && !req.headers.range) {
    void (async () => {
      const headers = { "user-agent": req.headers["user-agent"] || "Leen" }
      try { if (await writeResized({ res, url: target, width, CORS, headers })) return } catch { /* fall through to the plain proxy */ }
      if (!res.headersSent && !res.writableEnded) streamThrough(req, res, target, CORS)
    })()
    return true
  }
  streamThrough(req, res, target, CORS)
  return true
}

/** Request headers an upstream may need; the rest (cookies, origin, ...) stay here. */
const FORWARD = /^(x-plex-.*|x-emby-authorization|accept|content-type|range|api-key|x-user-agent|authorization|x-api-key)$/
const forwarded = (req) => Object.fromEntries(Object.entries(req.headers).filter(([k]) => FORWARD.test(k)))

/** A live playlist as one TS stream. 415 = it cannot be joined: play the playlist itself. */
async function joinThrough(req, res, target) {
  const ctl = new AbortController()
  res.on("close", () => ctl.abort())
  const { range: _, ...headers } = forwarded(req)
  try {
    await joinHls({ res, url: target, headers, guard, signal: ctl.signal, cors: CORS })
    res.end()
  } catch (e) {
    ctl.abort() // whatever is still open upstream
    if (res.headersSent) return res.destroy()
    res.writeHead(e instanceof Unjoinable ? 415 : e?.status ?? (/blocked target/.test(String(e)) ? 403 : 502), CORS).end(`${e?.message ?? e}`)
  }
}

/** The plain forward: any method/body, redirects followed by hand, HLS playlists rewritten, body streamed back. */
function streamThrough(req, res, target, CORS) {
  const ctl = new AbortController()
  res.on("close", () => ctl.abort()) // viewer left: stop pulling the upstream stream
  // an upstream that never answers would hold one of the browser's 6 connections to this origin (posters and the stream share them) until restart
  const slow = setTimeout(() => ctl.abort(new Error("upstream timeout")), 20000)
  ;(async () => {
    try {
      const init = { method: req.method, headers: forwarded(req), redirect: "manual", signal: ctl.signal }
      if (req.method !== "GET" && req.method !== "HEAD") {
        const chunks = []
        for await (const c of req) chunks.push(c)
        init.body = Buffer.concat(chunks)
      }
      let cur = target, up
      for (let n = 0; ; n++) {
        await guard(cur)
        up = await fetch(cur, init)
        const loc = up.status >= 300 && up.status < 400 && up.headers.get("location")
        if (!loc) break
        if (n >= 8) throw new Error("too many redirects")
        cur = new URL(loc, cur).href
        if (!/^https?:/.test(cur)) throw new Error("bad redirect")
        // A GET is redirected in the BROWSER (to /p?url=<where it went>), not followed here: a player keeps re-fetching a live playlist
        // from the URL its response came back under (XMLHttpRequest.responseURL), and an Xtream /live/<user>/<pass>/<id>.m3u8 answers
        // every hit with a 302 to a NEW session token. Followed here, each refresh re-opened a session on the panel and the panel
        // counted them as extra connections (403 / 502 within a minute); followed by the browser, the refreshes hit the token URL,
        // one session for the whole stream, exactly like direct playback. POSTs keep the manual chain (a body re-sent through a redirect
        // is the method change below, and the browser would drop it).
        if (req.method === "GET" || req.method === "HEAD") { clearTimeout(slow); void up.body?.cancel(); return res.writeHead(302, { ...CORS, location: `/p?url=${encodeURIComponent(cur)}` }).end() }
        if (up.status === 303 || ((up.status === 301 || up.status === 302) && req.method === "POST")) { init.method = "GET"; delete init.body }
      }
      clearTimeout(slow) // headers arrived: the body may stream for hours
      const type = up.headers.get("content-type") || ""
      const out = { ...CORS, "content-type": type }
      for (const h of ["content-range", "accept-ranges", "content-length"]) if (up.headers.get(h) && !(h === "content-length" && up.headers.get("content-encoding"))) out[h] = up.headers.get(h) // fetch already decoded the body
      if (up.status === 403 && /html/i.test(type)) { // Cloudflare "Website Access Blocked" (zone banned): tell the player which domain, it can't read the page
        const text = await up.text()
        delete out["content-length"]
        if (/Website Access Blocked|Cloudflare has restricted access/i.test(text)) out["x-leen-blocked"] = (/affected zone is <strong>([^<]+)</i.exec(text)?.[1] ?? new URL(cur).hostname).trim()
        return res.writeHead(up.status, out).end(text)
      }
      if (/mpegurl/i.test(type) || /\.m3u8(\?|$)/.test(cur)) {
        const wrap = (l) => "/p?url=" + encodeURIComponent(new URL(l, cur).href)
        const text = await up.text()
        delete out["content-length"]
        if (!/^\uFEFF?\s*#EXTM3U/.test(text)) return res.writeHead(up.status, out).end(text) // error page (e.g. a Cloudflare 403) behind a .m3u8 URL: pass it through untouched
        const body = text
          .split("\n")
          .map((l) => (l.startsWith("#") ? l.replace(/URI="([^"]+)"/g, (_, x) => `URI="${wrap(x)}"`) : l.trim() ? wrap(l.trim()) : l))
          .join("\n")
        return res.writeHead(up.status, out).end(body)
      }
      res.writeHead(up.status, out)
      if (!up.body) return res.end()
      Readable.fromWeb(up.body).on("error", () => res.destroy()).pipe(res)
    } catch (e) {
      clearTimeout(slow)
      if (!res.headersSent) res.writeHead(/blocked/.test(String(e)) ? 403 : 502, CORS).end(`${e}${e?.cause ? ` (${e.cause.code ?? e.cause})` : ""}`) // cause = ECONNREFUSED / ETIMEDOUT / ENOTFOUND
      else res.destroy()
    }
  })()
}
