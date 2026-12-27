/** The JSON messages of Gemini's Live API as pure functions (tv/crates/leen-voice/src/{config,proto}.rs). Tested by scripts/ask.check.ts.
 *  https://ai.google.dev/api/live: a client message has exactly one of setup, clientContent, realtimeInput, toolResponse. */

export const MODEL = "gemini-live-1"
export const IN_RATE = 16000, OUT_RATE = 24000 // mono PCM16 up and down
const WS = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService"

/** A Gemini key kept on this device, or a one-session token from a leen-token server. */
export type Auth = { key: string } | { token: string }
export type Json = Record<string, unknown>
export type Fn = { name: string; description: string; parameters: Json }
export type Call = { id: string; name: string; args: Json }
export type LiveEvent =
  | { type: "ready" | "interrupted" | "done" }
  | { type: "audio"; pcm: Int16Array }
  | { type: "said" | "heard"; text: string } // said = Leen's words, heard = the person's
  | { type: "calls"; calls: Call[] }

/** The address holds the credential: never log it. */
export const endpoint = (a: Auth) =>
  "key" in a ? `${WS}.BidiGenerateContent?key=${encodeURIComponent(a.key)}` : `${WS}.BidiGenerateContentConstrained?access_token=${encodeURIComponent(a.token)}`

export type Setup = { system: string; tools: Fn[]; voice?: string; search: boolean }
export const setupMessage = (c: Setup) => JSON.stringify({
  setup: {
    model: `models/${MODEL}`,
    generationConfig: { responseModalities: ["AUDIO"], ...(c.voice ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: c.voice } } } } : {}) },
    systemInstruction: { parts: [{ text: c.system }] },
    tools: [{ functionDeclarations: c.tools }, ...(c.search ? [{ googleSearch: {} }] : [])],
    inputAudioTranscription: {}, outputAudioTranscription: {},
  },
})
export const audioMessage = (pcm: Int16Array) => JSON.stringify({ realtimeInput: { audio: { data: toB64(pcm), mimeType: `audio/pcm;rate=${IN_RATE}` } } })
export const textMessage = (text: string) => JSON.stringify({ clientContent: { turns: [{ role: "user", parts: [{ text }] }], turnComplete: true } })
export const answerMessage = (c: Call, response: Json) => JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response }] } })

function toB64(pcm: Int16Array): string {
  const b = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  let s = ""
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
export function fromB64(data: string): Int16Array {
  const s = atob(data), n = s.length >> 1, out = new Int16Array(n)
  for (let i = 0; i < n; i++) out[i] = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8)
  return out
}

type Words = { text?: string }
type Server = {
  setupComplete?: unknown
  toolCall?: { functionCalls?: { id?: string; name: string; args?: Json }[] }
  serverContent?: { modelTurn?: { parts?: { text?: string; thought?: boolean; inlineData?: { mimeType?: string; data: string } }[] }; inputTranscription?: Words; outputTranscription?: Words; interrupted?: boolean; turnComplete?: boolean }
}
/** Every event in one server message, in the order to act on them. */
export function decode(json: string): LiveEvent[] {
  const m = JSON.parse(json) as Server
  const out: LiveEvent[] = []
  if (m.setupComplete) out.push({ type: "ready" })
  const calls = (m.toolCall?.functionCalls ?? []).filter((c) => c.id).map((c) => ({ id: c.id!, name: c.name, args: c.args ?? {} }))
  if (calls.length) out.push({ type: "calls", calls })
  const s = m.serverContent
  if (!s) return out
  if (s.inputTranscription?.text) out.push({ type: "heard", text: s.inputTranscription.text })
  for (const p of s.modelTurn?.parts ?? []) {
    if (p.inlineData) { if (p.inlineData.mimeType?.startsWith("audio/pcm")) out.push({ type: "audio", pcm: fromB64(p.inlineData.data) }) }
    else if (p.text && !p.thought) out.push({ type: "said", text: p.text })
  }
  if (s.outputTranscription?.text) out.push({ type: "said", text: s.outputTranscription.text })
  if (s.interrupted) out.push({ type: "interrupted" })
  if (s.turnComplete) out.push({ type: "done" })
  return out
}

/** Why the socket closed before the session was up: "auth" = the credential was refused, "refused" = the session as configured was, else the network. */
export function closedWhy(code: number, reason: string): "auth" | "refused" | "network" {
  if (code !== 1007 && code !== 1008) return "network"
  return /api[ _]key|token|credential|unauthenticated|permission/i.test(reason) ? "auth" : "refused"
}

/** Loudness of a chunk, 0..1 (speech sits around .3 to .8). */
export function level(pcm: Int16Array): number {
  if (!pcm.length) return 0
  let s = 0
  for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i]
  return Math.min(1, (Math.sqrt(s / pcm.length) / 32768) * 6)
}
