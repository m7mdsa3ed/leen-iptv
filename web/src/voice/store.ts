import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { Item } from "@/lib/types"
import type { Meta, PersonInfo } from "@/lib/meta/types"
import type { Programme } from "@/player/programme"

/* What Ask Leen shows, and how it reaches Gemini. A leaf: the player and the shell read it, the engine (ask.ts) writes it. */

export type AskState = "off" | "connecting" | "listening" | "thinking" | "speaking" | "failed"
/** A title or channel an answer is about; `out` = the metadata providers know it, no source has it. */
export type Entry = { item: Item; out?: boolean }
export type OnNow = Entry & { now?: Programme; next?: Programme }
export type Block =
  | { type: "titles"; heading: string; list: Entry[] }
  | { type: "live"; heading: string; list: OnNow[] }
  | { type: "title"; entry: Entry; meta: Meta }
  | { type: "person"; info: PersonInfo }
  | { type: "facts"; heading: string; rows: [string, string][] }
  | { type: "table"; heading: string; columns: string[]; rows: string[][] }
  | { type: "text"; heading: string; body: string }
export type Step = { id: string; what: string; done: boolean }
/** What was said and done since the person last spoke. `before` = what was answered to the same question before a tool ran. */
export type Turn = { user: string; reply: string; before: string; shown: string[]; steps: Step[]; over: boolean }
export const NO_TURN: Turn = { user: "", reply: "", before: "", shown: [], steps: [], over: false }

type S = { open: boolean; state: AskState; error: string; setup: boolean; mic: boolean; note: string; turn: Turn; view: Block[] | null }
/** `setup` = it failed because nothing is set up yet; `mic` = the microphone is on; `note` = why it is not. */
export const useAsk = create<S>(() => ({ open: false, state: "off", error: "", setup: false, mic: false, note: "", turn: NO_TURN, view: null }))
/** Loudness of the person and of Leen, 0..1. Read every frame by the orb, so not in the store. */
export const levels = { in: 0, out: 0 }

/** Settings > Ask Leen. On this device only: it is not in the synced settings, and nothing here is ever logged. */
export type AskCfg = { key: string; tokenUrl: string; secret: string; voice: string; mic: boolean }
export const useAskCfg = create<AskCfg>()(persist((): AskCfg => ({ key: "", tokenUrl: "", secret: "", voice: "", mic: true }), { name: "leen-ask" }))
/** Gemini's own voices; "" = its default. */
export const VOICES = ["Kore", "Puck", "Charon", "Aoede", "Fenrir", "Leda", "Orus", "Zephyr"] as const
