/** The saved conversations with Leen (tv/crates/leen-app/src/voice/chats.rs): what was asked, what was answered and the titles that were shown. */

/** Chats kept on the device; the oldest go first. */
export const KEEP = 100
/** The turns of an earlier chat the model is told of, and how much of each. */
const TOLD_TURNS = 12, TOLD_CHARS = 600

export type Said = { user: string; reply: string; shown: string[] }
export type Chat = { id: string; profile: string; at: number; turns: Said[] }

const cut = (s: string, most: number) => { const c = Array.from(s.trim()); return c.length <= most ? c.join("") : c.slice(0, most).join("") + "\u2026" }

/** What it was first about; "" when nothing was asked in words. */
export const chatTitle = (c: Chat) => cut(c.turns.find((x) => x.user.trim())?.user ?? "", 60)

/** The end of the conversation, as the model is told of it. */
export const told = (c: Chat) => c.turns.slice(-TOLD_TURNS).map((x) =>
  `Person: ${cut(x.user, TOLD_CHARS)}\n${x.shown.length ? `(On screen: ${x.shown.join(", ")})\n` : ""}${x.reply.trim() ? `You: ${cut(x.reply, TOLD_CHARS)}\n` : ""}`).join("")

/** `list` (newest first) with `c` added or replaced by its newer self. */
export const putChat = (list: Chat[], c: Chat) => [c, ...list.filter((x) => x.id !== c.id)].slice(0, KEEP)

/** What a damaged or foreign file holds is left out instead of breaking the page. */
export const readChats = (v: unknown): Chat[] => (Array.isArray(v) ? v : []).filter((c): c is Chat => !!c && typeof c.id === "string" && typeof c.at === "number" && Array.isArray(c.turns))
