import { useRoute } from "@/lib/nav"
import { isTv } from "@/lib/device"
import { logError, logQuiet } from "@/lib/errlog"
import { t } from "@/lib/i18n"
import { micSupported } from "@/lib/media/mic"
import { HttpError, explain, plexFetch } from "@/lib/net"
import { useApp } from "@/lib/store"
import { openMic, openSpeaker, type Mic, type Speaker } from "./audio"
import { newChat, saveChat, useChats } from "./chats"
import { told, type Chat } from "./chats-pure"
import { clearRefs } from "./library"
import type { Auth, Call, LiveEvent, Setup } from "./live-pure"
import { connect, LiveError, type Live } from "./session"
import { levels, NO_TURN, useAsk, useAskCfg, type Block, type Entry, type OnNow, type Turn } from "./store"
import { play, run, stepOf, TOOLS, type Host } from "./tools"

/**
 * Ask Leen: a Gemini Live conversation that knows the library and can drive the app (tv/crates/leen/src/voice/mod.rs). The microphone
 * streams up, the spoken answer plays, and the model's calls (tools.ts) look things up, draw views and move through the app. dock.tsx draws it.
 * The microphone is not sent while the answer plays, so a speaker cannot interrupt its own answer; pressing the orb does.
 * Without a microphone (a TV: webOS gives web apps none; a refused permission) the question is typed, and still answered aloud.
 */

/** Nobody says anything for this long: the microphone is not left open. */
const IDLE_MS = 45000
/** After playback started or a goodbye, this long without a word closes it. */
const LEAVE_MS = 2500

const SYSTEM = `You are Leen, the assistant of a TV app that plays live IPTV channels, movies and shows from IPTV, Plex and Jellyfin.
Answer in the language the person uses, in one or two short spoken sentences.
You can do everything in the app: find titles and channels, tell what a title is about, recommend, read the TV guide, play, control the video, and open any page. Act instead of explaining how: when they ask to watch something, play it; when they ask to go somewhere, go there. Look things up with the tools before you answer about the library, the guide or a title.
Results of the tools are drawn on the screen as cards by themselves: never read a list aloud, say what stands out and ask which one. When the answer is a comparison (a table), several facts or steps, draw it with show and say only the conclusion.
Use refs from earlier results when they say 'that one', 'the second' or a title that is on screen.
Titles and channels are often written in English or Arabic in the library: when a search finds nothing, try the other spelling once.
For news, sports results, weather and anything else outside the app, use Google Search.
If a tool reports an error, say so plainly and offer one alternative. Never invent titles, channels or times that a tool did not return.
When they say thanks or goodbye and want nothing more, call close_assistant.`

const set = useAsk.setState, now = useAsk.getState
const turn = (f: (x: Turn) => Partial<Turn>) => set((s) => ({ turn: { ...s.turn, ...f(s.turn) } }))

let gen = 0 // bumped by every open and close: what an older conversation still delivers is dropped
let live: Live | null = null
let mic: Mic | null = null
let speaker: Speaker | null = null
let chat: Chat | null = null
let at = -1 // the turn's place in the chat, once it is kept there
let queued = "" // asked before the session was up
let heard = false // something other than silence came from the microphone
let leaving = false, dropping = false // dropping = the rest of an interrupted answer
let asked = false // something was asked since the view was drawn
let active = 0, lastAudio = 0, timer = 0

/** Ask Leen is part of Spotlight, for a picked profile. */
export const canAsk = () => { const s = useApp.getState(); return s.settings.layout === "spotlight" && !!s.profileId && !["welcome", "profiles", "sources", "link"].includes(useRoute.getState().stack[0].name) }

const talking = () => (speaker?.left() ?? 0) > 0 || Date.now() - lastAudio < 400

/** Opens it: a new chat, or on with a saved one. Call it from the click itself (browsers only let sound start from one). */
export function openAsk(chatId?: string) {
  if (!canAsk()) return
  if (now().open) closeAsk()
  const saved = chatId ? useChats.getState().list.find((c) => c.id === chatId) : undefined
  const last = saved?.turns[saved.turns.length - 1]
  chat = saved ? { ...saved, turns: [...saved.turns] } : newChat()
  at = last ? chat.turns.length - 1 : -1
  leaving = dropping = asked = false
  queued = ""
  clearRefs()
  active = Date.now()
  speaker ??= openSpeaker()
  set({ open: true, state: "connecting", error: "", setup: false, note: "", view: null, turn: last ? { ...NO_TURN, ...last, over: true } : NO_TURN })
  gen++
  timer = window.setInterval(tick, 200)
  if (micSupported() && !isTv && useAskCfg.getState().mic) void startMic()
  void start()
}

export function closeAsk() {
  if (!now().open) return
  keep()
  gen++
  clearInterval(timer)
  live?.close(); live = null
  mic?.stop(); mic = null
  speaker?.close(); speaker = null
  levels.in = levels.out = 0
  set({ open: false, state: "off", mic: false, view: null })
}

/** The orb, or the voice key: opens it, interrupts the answer, else turns the microphone on or off. */
export function pressOrb() {
  if (now().state === "speaking") {
    speaker?.clear()
    dropping = true; lastAudio = 0
    set({ state: "listening" })
  } else if (mic) { stopMic(); useAskCfg.setState({ mic: false }) }
  else if (micSupported()) { useAskCfg.setState({ mic: true }); void startMic(); if (!live && now().state !== "connecting") void start() }
}

async function startMic() {
  const mine = gen
  heard = false
  let zeros = 0
  try {
    const m = await openMic((pcm, loud) => {
      if (mine !== gen) return
      if (!heard) { if (loud) heard = true; else if (++zeros > 75) return stopMic(t("ask.mic.silent")) } // 3 s of true zeros: muted or dead
      const quiet = talking()
      levels.in = quiet ? 0 : loud
      if (!quiet) live?.audio(pcm)
    }, () => { if (mine === gen) stopMic(t("ask.mic.none")) })
    if (mine !== gen || mic) return m.stop()
    mic = m
    active = Date.now()
    set({ mic: true, note: "" })
  } catch (e) { if (mine === gen) set({ note: e instanceof Error ? e.message : String(e) }) }
}
/** `note` = why, when it was not the person who turned it off. */
export function stopMic(note = "") {
  if (!mic && !note) return
  mic?.stop(); mic = null
  levels.in = 0
  set({ mic: false, note })
}

async function credential(): Promise<Auth | null> {
  const c = useAskCfg.getState()
  if (c.key) return { key: c.key }
  if (!c.tokenUrl) return null
  const base = c.tokenUrl.replace(/\/+$/, ""), url = base.endsWith("/token") ? base : `${base}/token`
  const r = await plexFetch(url, useApp.getState().settings.proxy, { method: "POST", headers: { Authorization: `Bearer ${c.secret}` } }, 15000)
  const { token } = (await r.json()) as { token?: string }
  if (!token) throw new Error(t("ask.err.token"))
  return { token }
}

/** What went wrong, in words. The address of the session holds the key, so it is in neither the text nor the log. */
function say(e: unknown): string {
  if (e instanceof LiveError) return e.why === "auth" ? t("ask.err.auth", { msg: e.message }) : e.why === "refused" ? t("ask.err.refused", { msg: e.message }) : t("ask.err.network")
  if (e instanceof HttpError && e.status === 401) return t("ask.err.secret")
  return explain(e, t("ask.err.server"))
}

async function start() {
  const mine = gen
  set({ state: "connecting", error: "", setup: false })
  const before = chat ? told(chat) : ""
  const names = useApp.getState().sources.filter((s) => s.enabled !== false).map((s) => s.name).join(", ")
  const setup: Setup = {
    system: `${SYSTEM}\nIt is ${new Date().toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" })}. Connected sources: ${names || "none"}.${before && `\nThis conversation goes on from what was already said:\n${before}`}`,
    tools: TOOLS, voice: useAskCfg.getState().voice || undefined, search: true,
  }
  const on = (e: LiveEvent) => { if (mine === gen) event(e) }
  const gone = (reason: string) => { if (mine === gen) ended(reason) }
  try {
    const auth = await credential()
    if (mine !== gen) return
    if (!auth) { stopMic(); set({ state: "failed", error: t("ask.err.setup"), setup: true }); return }
    // Google Search is not part of every key's plan, everything else is; a token is good for one session, so it is not tried twice
    const l = await connect(auth, setup, on, gone).catch((e: unknown) => {
      if (!("key" in auth) || (e instanceof LiveError && e.why !== "refused")) throw e
      logQuiet("Ask Leen with Google Search")(e)
      return connect(auth, { ...setup, search: false }, on, gone)
    })
    if (mine !== gen) return l.close()
    live = l
    active = Date.now()
    set({ state: "listening" })
    if (queued) { const q = queued; queued = ""; l.text(q); set({ state: "thinking" }) }
  } catch (e) {
    if (mine !== gen) return
    logError(e, { kind: "network", ctx: "Ask Leen" })
    stopMic()
    set({ state: "failed", error: say(e) })
  }
}

/** The server ends a session after two quiet minutes: the next question connects again, and the chat so far goes along. */
function ended(reason: string) {
  live = null
  keep()
  stopMic()
  if (now().state === "listening") return
  if (reason) logError(new Error(reason), { kind: "network", level: "warn", ctx: "Ask Leen" })
  set({ state: "failed", error: reason ? t("ask.err.refused", { msg: reason }) : t("ask.err.network") })
}

/** A typed question. */
export function sendAsk(text: string) {
  const q = text.trim()
  if (!q) return
  speaker?.clear()
  dropping = false; lastAudio = 0
  active = Date.now()
  heardUser(q)
  if (live) { live.text(q); set({ state: "thinking" }) }
  else { queued = q; if (now().state !== "connecting") void start() }
}

/** The person's words, as they arrive. */
function heardUser(text: string) {
  const x = now().turn
  if (x.over || x.reply || x.steps.length) { keep(); at = -1; set({ turn: NO_TURN }) }
  turn((c) => ({ user: c.user + text }))
  asked = true; leaving = false
}

/** The answer's words, as they arrive. */
function heardLeen(text: string) {
  const x = now().turn
  if (x.over && x.reply) turn((c) => ({ before: `${c.before} ${c.reply}`.trim(), reply: "", steps: [] })) // it goes on after a tool: what was asked stays
  if (asked && now().view?.some((b) => b.type !== "titles" && b.type !== "live")) set({ view: null }) // an answer without a view of its own: the last answer's is out of place
  asked = false
  turn((c) => ({ over: false, reply: c.reply + text }))
}

function event(e: LiveEvent) {
  active = Date.now()
  switch (e.type) {
    case "audio":
      if (dropping) return
      speaker?.play(e.pcm)
      lastAudio = Date.now()
      if (now().state !== "speaking") set({ state: "speaking" })
      return
    case "said": return heardLeen(e.text)
    case "heard":
      heardUser(e.text)
      if (now().state === "listening") set({ state: "thinking" })
      return
    case "calls":
      set({ state: "thinking" })
      for (const c of e.calls) void tool(c)
      return
    case "interrupted":
      speaker?.clear()
      lastAudio = 0
      keep()
      set({ state: "listening" })
      return
    case "done":
      dropping = false
      turn(() => ({ over: true }))
      keep()
      if (now().state !== "speaking") set({ state: "listening" })
  }
}

const host: Host = {
  view: (view) => {
    if (!view) return set({ view: null })
    turn(() => ({ shown: view.flatMap((b) => (b.type === "titles" || b.type === "live" ? b.list.map((x) => x.item.name) : b.type === "title" ? [b.entry.item.name] : [])).slice(0, 8) }))
    asked = false
    set({ view })
  },
  guide: (rows) => {
    const by = new Map(rows.map((r) => [r.item.id, r]))
    const fill = (b: Block): Block => (b.type === "live" ? { ...b, list: b.list.map((r): OnNow => by.get(r.item.id) ?? r) } : b)
    set((s) => ({ view: s.view && s.view.map(fill) }))
  },
  leave: () => { leaving = true },
  close: closeAsk,
}
/** What a tool still does once the conversation it belongs to is over: nothing. */
const hostOf = (mine: number): Host => ({
  view: (b) => { if (mine === gen) host.view(b) }, guide: (r) => { if (mine === gen) host.guide(r) }, leave: () => { if (mine === gen) host.leave() }, close: () => { if (mine === gen) host.close() },
})

async function tool(c: Call) {
  const mine = gen, what = stepOf(c)
  if (what) turn((x) => ({ steps: [...x.steps, { id: c.id, what, done: false }] }))
  const answer = await run(c, hostOf(mine))
  if (mine !== gen) return
  active = Date.now()
  live?.answer(c, answer)
  turn((x) => ({ steps: x.steps.map((s) => (s.id === c.id ? { ...s, done: true } : s)) }))
}

/** OK on a card of the view: it opens or plays, and the talk is over. */
export function pickEntry(e: Entry, playIt: boolean) {
  if (e.out) return
  closeAsk()
  const nothing: Host = { view: () => {}, guide: () => {}, leave: () => {}, close: () => {} }
  const open = () => useRoute.getState().go("detail", { id: e.item.id })
  if (!playIt && e.item.kind !== "live") return open()
  play(e, nothing).then((r) => { if (r.error) open() }, (x: unknown) => { logError(x, { ctx: "Ask Leen" }); open() }) // its page says what is there instead
}

/** Saves what was said since the last time. */
function keep() {
  if (!chat) return
  const x = now().turn, said = { user: x.user.trim(), reply: `${x.before} ${x.reply}`.trim(), shown: x.shown }
  if (!said.user && !said.reply) return
  if (at < 0) at = chat.turns.length
  if (JSON.stringify(chat.turns[at]) === JSON.stringify(said)) return
  chat = { ...chat, at: Date.now(), turns: [...chat.turns.slice(0, at), said] }
  saveChat(chat)
}

function tick() {
  const s = now()
  levels.out = s.state === "speaking" ? 1 : 0
  if (s.state === "speaking" && !talking()) set({ state: "listening" })
  if (now().state !== "listening" || talking()) return
  const quiet = Date.now() - active
  if (leaving && quiet > LEAVE_MS) closeAsk()
  else if (mic && quiet > IDLE_MS) stopMic()
}
