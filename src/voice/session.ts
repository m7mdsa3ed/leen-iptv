import { answerMessage, audioMessage, closedWhy, decode, endpoint, setupMessage, textMessage, type Auth, type Call, type Json, type LiveEvent, type Setup } from "./live-pure"

/** One conversation with Gemini Live over a WebSocket. */
export type Live = { audio: (pcm: Int16Array) => void; text: (s: string) => void; answer: (c: Call, response: Json) => void; close: () => void }
/** The session could not start. `why` picks the words the person reads; the message is what the server said (never the address, it holds the key). */
export class LiveError extends Error {
  why: "auth" | "refused" | "network"
  constructor(why: LiveError["why"], said: string) { super(said); this.why = why }
}

const SETUP_MS = 15000
const utf8 = new TextDecoder()

/** Connects and waits for setupComplete. `onClose` is only called for a session that was up and that this side did not close. */
export function connect(auth: Auth, setup: Setup, on: (e: LiveEvent) => void, onClose: (reason: string) => void): Promise<Live> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint(auth))
    ws.binaryType = "arraybuffer"
    let up = false, mine = false
    const timer = window.setTimeout(() => { mine = true; ws.close(); reject(new LiveError("network", "no answer")) }, SETUP_MS)
    const send = (s: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(s) }
    ws.onopen = () => send(setupMessage(setup))
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      for (const ev of decode(typeof e.data === "string" ? e.data : utf8.decode(e.data))) {
        if (ev.type !== "ready") { on(ev); continue }
        up = true
        clearTimeout(timer)
        resolve({ audio: (p) => send(audioMessage(p)), text: (s) => send(textMessage(s)), answer: (c, r) => send(answerMessage(c, r)), close: () => { mine = true; ws.close(1000) } })
      }
    }
    ws.onclose = (e) => {
      clearTimeout(timer)
      if (mine) return
      if (up) onClose(e.reason)
      else reject(new LiveError(closedWhy(e.code, e.reason), e.reason || `closed (${e.code})`))
    }
  })
}
