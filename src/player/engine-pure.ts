/** Playback engine decisions, pure (node scripts/engine.check.ts): which engine plays a URL, and what each kind of failure does.
    engine.ts applies them; nothing here touches the DOM or hls.js / mpegts.js. */

export type EngineKind = "hls" | "mpegts" | "native"

/** Judged on the raw (unproxied) URL: the proxy wraps it in /p?url=. */
export const isHlsUrl = (raw: string) => /\.m3u8(\?|$)/i.test(raw) || /[?&]output=m3u8/i.test(raw)

/** mpegts.js for a playlist our proxy joins into one TS stream (`join`), hls.js for playlists (and for a URL whose native playback failed: some servers 302 a .mp4 to a playlist), mpegts.js for live TS, else the <video> itself. */
export function pickEngine(o: { raw: string; live: boolean; viaHls: boolean; join?: boolean; hls: boolean; mpegts: boolean }): EngineKind {
  if (o.join && o.mpegts) return "mpegts"
  if ((o.viaHls || isHlsUrl(o.raw)) && o.hls) return "hls"
  if (o.live && o.mpegts) return "mpegts"
  return "native"
}

/** The engine script to load before `pickEngine` can decide, or null when it can decide now. `has` = isSupported() of a loaded script,
    undefined = not loaded yet (assumed supported until it is). Loading only what the pick needs gives the same choice as having both. */
export function engineToLoad(o: { raw: string; live: boolean; viaHls: boolean; join?: boolean }, has: { hls?: boolean; mpegts?: boolean }): "hls" | "mpegts" | null {
  const k = pickEngine({ ...o, hls: has.hls ?? true, mpegts: has.mpegts ?? true })
  return k !== "native" && has[k] === undefined ? k : null
}

/** Why playback stopped for good; engine.ts turns it into the sentence (statusMsg / corsHint / errors.*). `account` = worth asking an Xtream server whether the account is at its connection limit. */
export type Fail =
  | { why: "http"; code: number; account: true }
  | { why: "cors" | "decode" | "unavailable" | "offline" | "stuck" | "format" | "corrupt" | "cannot"; account: boolean }
  | { why: "blocked"; host: string; account: false }

export const MAX_TRIES = 3 // recoveries per outage (hls network / media, mpegts)
export const MAX_AUTO = 2 // watchdog restarts before "stuck"
export const watchdogMs = (live: boolean) => (live ? 15000 : 25000) // connected but nothing played: restart
export const ZAP_DELAY = 300 // zapping fast (CH+ held): only the channel you settle on opens a connection
export const HANDOFF_MS = 1000 // a new stream waits this long after the last one closed: a provider allowing 1-2 connections still counts the old one for a moment

/** A failure that would end playback. Right after a switch (next episode, another movie) the provider often refuses the new stream
    until it has dropped the old connection, so it is retried (2 s, 4 s) while automatic restarts are left; a missing title (404/410)
    and anything not the account's (Cloudflare block) fail at once. */
export function failAction(f: Fail, tries: number): { do: "retry"; ms: number } | { do: "fail" } {
  if (!f.account || tries >= MAX_AUTO || (f.why === "http" && (f.code === 404 || f.code === 410))) return { do: "fail" }
  return { do: "retry", ms: 2000 * (tries + 1) }
}

export type HlsErr = { type: "network" | "media" | "other"; code?: number; blocked?: string }
export type HlsAct = { do: "proxy" } | { do: "restart" } | { do: "recover" } | { do: "fail"; fail: Fail }

/** A fatal hls.js error. `tries` = recoveries spent in this outage (reset by every buffered fragment); `direct` = the manifest was fetched without the proxy;
    `parsed` = a manifest was read. 4xx never fixes itself, so it fails at once; a direct manifest that could not be fetched at all goes through the proxy once. */
export function hlsAction(e: HlsErr, o: { tries: number; direct: boolean; parsed: boolean }): HlsAct {
  const http = !!e.code && e.code >= 400
  // 502/503/504 = the gateway, not the title: retried like a network error once a manifest was read (startLoad refetches levels and fragments);
  // a manifest that never loaded fails here and failAction re-attaches it (with a cache-busting query, use-playback)
  const gateway = e.code === 502 || e.code === 503 || e.code === 504
  if (o.direct && e.type === "network" && !http && !o.parsed) return { do: "proxy" }
  if (e.type === "network" && (!http || (gateway && o.parsed)) && o.tries < MAX_TRIES) return { do: "restart" }
  if (e.type === "media" && o.tries < MAX_TRIES) return { do: "recover" }
  if (e.code === 403 && e.blocked) return { do: "fail", fail: { why: "blocked", host: e.blocked, account: false } } // Cloudflare, not the account
  if (http) return { do: "fail", fail: { why: "http", code: e.code!, account: true } }
  return { do: "fail", fail: { why: e.type === "network" ? "cors" : e.type === "media" ? "decode" : "unavailable", account: true } }
}

/** A mpegts.js error: retry after a growing pause (1s, 2s, 3s), unless the server answered with an HTTP error. */
export function mpegtsAction(code: number | undefined, tries: number): { do: "retry"; ms: number } | { do: "fail"; fail: Fail } {
  if (code && code >= 400) return { do: "fail", fail: { why: "http", code, account: true } }
  if (tries < MAX_TRIES) return { do: "retry", ms: 1000 * (tries + 1) }
  return { do: "fail", fail: { why: "offline", account: true } }
}

export const JOIN_PAUSE_MS = 60000 // a joined channel paused for longer starts again at the live edge: mpegts.js stops loading for good once the pause filled its buffer

/** A joined channel failed. Before the first picture hls.js takes the playlist over (it also finds the real reason of a refusal), and `never` = the
    server said it cannot be joined (415), so this channel is not tried again; once it played it is a dropped connection, retried like any mpegts.js one. */
export function joinAction(code: number | undefined, played: boolean): { do: "hls"; never: boolean } | { do: "retry" } {
  return played ? { do: "retry" } : { do: "hls", never: code === 415 }
}

/** `url` (the raw URL, or the proxy URL wrapping it) with a throwaway `_=<n>` on the raw URL: a retry never reuses a cached redirect to an expired session. */
export function bustUrl(url: string, raw: string, n: number | string): string {
  const busted = `${raw}${raw.includes("?") ? "&" : "?"}_=${n}`
  if (url === raw) return busted
  const enc = encodeURIComponent(raw)
  return url.includes(enc) ? url.replace(enc, encodeURIComponent(busted)) : url.includes(raw) ? url.replace(raw, busted) : url
}

/** An Xtream VOD playlist (`/movie|series/<user>/<pass>/<id>.m3u8`) as the same id's file, or null for any other URL. */
export const fileUrl = (raw: string): string | null => (/\/(movie|series)\/[^/]+\/[^/]+\/[^/?]+\.m3u8(\?|$)/i.test(raw) ? raw.replace(/\.m3u8(\?|$)/i, ".mp4$1") : null)

/** hls.js gave up on an Xtream VOD playlist (after the automatic retries): try the same id as a file through the <video> once, the reverse of
    `nativeAction`'s hls.js try (the panel's HLS remux can be broken while the file plays). Not for a refusal the file would get too (4xx) or a Cloudflare block. */
export function fileAction(f: Fail, o: { live: boolean; canFile: boolean }): boolean {
  if (!o.canFile || o.live || f.why === "blocked") return false
  return !(f.why === "http" && f.code < 500)
}

/** The <video> failed natively: a media server's direct file falls back to its transcoder; a VOD URL gets one try through hls.js
    (a .mp4 that redirects to a playlist); anything else is the media error code (3 = decode, 4 = format). */
export function nativeAction(o: { fallback: boolean; live: boolean; usedHls: boolean; triedHls: boolean; hlsOk: boolean; code?: number }): { do: "fallback" } | { do: "hls" } | { do: "fail"; fail: Fail } {
  if (o.fallback) return { do: "fallback" }
  if (!o.live && !o.usedHls && !o.triedHls && o.hlsOk) return { do: "hls" }
  return { do: "fail", fail: { why: o.code === 4 ? "format" : o.code === 3 ? "corrupt" : "cannot", account: true } }
}
