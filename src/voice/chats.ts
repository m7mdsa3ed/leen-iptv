import { get, set } from "idb-keyval"
import { create } from "zustand"
import { logError, logQuiet } from "@/lib/errlog"
import { useApp } from "@/lib/store"
import { putChat, readChats, type Chat } from "./chats-pure"

/** Kept on this device only (IndexedDB), never synced. The older assistant's chats sat under other keys and are deleted by lib/store.ts. */
const KEY = "leen-ask-chats"

type S = { list: Chat[]; ready: boolean; problem: boolean }
export const useChats = create<S>(() => ({ list: [], ready: false, problem: false }))

const boot = (async () => get<unknown>(KEY))().then( // async: without IndexedDB (some private windows) it throws at once
  (v) => useChats.setState((s) => ({ list: s.list.reduceRight(putChat, readChats(v)), ready: true })),
  (e) => { logError(e, { kind: "storage", ctx: "Read Ask Leen chats" }); useChats.setState({ ready: true, problem: true }) },
)
/** Saved once the old list is in, and never over one that could not be read. */
const save = () => void boot.then(() => { if (!useChats.getState().problem) return set(KEY, useChats.getState().list) }).catch(logQuiet("Save Ask Leen chats", "storage"))

const change = (f: (l: Chat[]) => Chat[]) => { useChats.setState((s) => ({ list: f(s.list) })); save() }
const me = () => useApp.getState().profileId ?? ""
export const saveChat = (c: Chat) => change((l) => putChat(l, c))
export const removeChat = (id: string) => change((l) => l.filter((c) => c.id !== id))
/** The picked profile's chats; the others' stay. */
export const clearChats = () => change((l) => l.filter((c) => c.profile !== me()))
export const newChat = (): Chat => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, profile: me(), at: Date.now(), turns: [] })
/** The picked profile's chats, newest first. */
export const myChats = () => useChats.getState().list.filter((c) => c.profile === me())
