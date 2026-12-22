// node scripts/ask.check.ts : Ask Leen's pure parts (Live API messages, saved chats, name matching)
import assert from "node:assert/strict"
import { answerMessage, audioMessage, closedWhy, decode, endpoint, fromB64, level, setupMessage, textMessage } from "../src/voice/live-pure.ts"
import { chatTitle, KEEP, putChat, readChats, told, type Chat } from "../src/voice/chats-pure.ts"
import { distance, longest, wordsOf } from "../src/voice/match-pure.ts"
import { fold } from "../src/lib/i18n/pure.ts"

/* messages */
assert.ok(endpoint({ key: "a b" }).endsWith(".BidiGenerateContent?key=a%20b"))
assert.ok(endpoint({ token: "auth_tokens/x" }).endsWith(".BidiGenerateContentConstrained?access_token=auth_tokens%2Fx"))
const tools = [{ name: "search", description: "d", parameters: { type: "object" } }]
const s = JSON.parse(setupMessage({ system: "hi", tools, voice: "Kore", search: true })).setup
assert.equal(s.model, "models/gemini-live-1")
assert.equal(s.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore")
assert.deepEqual(s.tools, [{ functionDeclarations: tools }, { googleSearch: {} }])
const bare = JSON.parse(setupMessage({ system: "hi", tools, search: false })).setup
assert.equal(bare.tools.length, 1); assert.equal(bare.generationConfig.speechConfig, undefined)
const pcm = new Int16Array([0, 1, -1, 32767, -32768])
const a = JSON.parse(audioMessage(pcm)).realtimeInput.audio
assert.equal(a.mimeType, "audio/pcm;rate=16000"); assert.deepEqual(fromB64(a.data), pcm)
assert.equal(JSON.parse(textMessage("yo")).clientContent.turns[0].parts[0].text, "yo")
assert.deepEqual(JSON.parse(answerMessage({ id: "1", name: "play", args: {} }, { ok: 1 })).toolResponse.functionResponses, [{ id: "1", name: "play", response: { ok: 1 } }])

assert.deepEqual(decode('{"setupComplete":{}}'), [{ type: "ready" }])
assert.deepEqual(decode(JSON.stringify({ toolCall: { functionCalls: [{ id: "7", name: "app_state" }, { name: "no id" }] } })), [{ type: "calls", calls: [{ id: "7", name: "app_state", args: {} }] }])
const all = decode(JSON.stringify({ serverContent: {
  inputTranscription: { text: "play" }, outputTranscription: { text: "Sure" }, interrupted: true, turnComplete: true,
  modelTurn: { parts: [{ text: "hmm", thought: true }, { inlineData: { mimeType: "audio/pcm;rate=24000", data: a.data } }, { inlineData: { mimeType: "image/png", data: "" } }] },
}, usageMetadata: {} }))
assert.deepEqual(all.map((e) => e.type), ["heard", "audio", "said", "interrupted", "done"])
assert.equal(closedWhy(1007, "API key not valid. Please pass a valid API key."), "auth")
assert.equal(closedWhy(1008, "models/x is not found"), "refused"); assert.equal(closedWhy(1006, ""), "network")
assert.equal(level(new Int16Array(10)), 0); assert.ok(level(new Int16Array(10).fill(9000)) > 0.5)

/* chats */
const chat = (id: string, n = 1): Chat => ({ id, profile: "p", at: n, turns: Array.from({ length: n }, (_, k) => ({ user: `q${k}`, reply: "x".repeat(900), shown: k === n - 1 ? ["Dune"] : [] })) })
let list: Chat[] = []
for (let i = 0; i < KEEP + 5; i++) list = putChat(list, chat(`c${i}`))
assert.equal(list.length, KEEP); assert.equal(list[0].id, "c104")
list = putChat(list, chat("c50", 2))
assert.equal(list[0].turns.length, 2); assert.equal(list.filter((c) => c.id === "c50").length, 1)
const said = told(chat("x", 20))
assert.ok(!said.includes("q7\n") && said.includes("Person: q8\n") && said.includes("(On screen: Dune)") && said.length < 12 * 700)
assert.equal(chatTitle(chat("x")), "q0"); assert.equal(chatTitle({ ...chat("x"), turns: [] }), "")
assert.deepEqual(readChats({ oops: 1 }), []); assert.equal(readChats([null, 3, chat("ok"), { id: "no turns", at: 1 }]).length, 1)

/* names */
const d = (n: string, q: string) => distance(fold(n), fold(q), wordsOf(q))
assert.deepEqual([d("Dune", "dune"), d("Dune: Part Two", "Dune"), d("EN - Dune (2021)", "dune"), d("beIN Sport 1 HD", "bein sports 1"), d("Alien", "dune")], [0, 1, 2, 3, -1])
assert.equal(longest("the godfather"), "godfather")
console.log("ask ok")
