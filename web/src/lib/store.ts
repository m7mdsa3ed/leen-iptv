import { create } from "zustand"
import { del } from "idb-keyval"
import { logError } from "./errlog"
import type { ColorThemeId } from "@/lib/themes"
import { persist, type PersistStorage } from "zustand/middleware"
import { DEFAULT_LAYOUT, LAYOUT_IDS } from "./layouts"
import type { ProviderCfg } from "./meta/types"
import { isTv } from "./device"
import { resolveLang, translate } from "./i18n/pure"
import { ar, en } from "./i18n/locales"
import type { LayoutId } from "./layouts"
import type { MetaMatch, Profile, Source, Watch } from "./types"
import type { McpAccess, McpDevice } from "./sync/merge"
import type { SubsCfg } from "./subs-pure"
import type { More } from "./browse-pure"
import type { GridSize } from "./cards"

/** A user-made group of live channels (name is its key within a profile). */
export type LiveList = { name: string; items: string[] }
type PData = { favs: string[]; recents: string[]; progress: Record<string, { pos: number; dur: number; t: number; next?: 1 }>; lists?: LiveList[] }
export type Settings = { proxy: string; proxyStreams: boolean; liveExt: "m3u8" | "ts"; tvScale: number; trackHistory: boolean; accountChoice: "unset" | "guest" | "account"; theme: "system" | "dark" | "light"; colorTheme?: ColorThemeId; layout: LayoutId; motion: "full" | "reduced" | "off"; sourceBadges: boolean; language: "auto" | "en" | "ar"; keyboard?: "auto" | "on" | "off"; catNav?: "bar" | "sidebar"; pickOnFocus?: boolean; screensaver?: number; saverStyle?: "art" | "clock"; splashSound?: boolean; cardSize?: "small" | "normal" | "large" | "xl"; gridSize?: GridSize; cardInfo?: "show" | "hide"; epView?: "list" | "row" | "grid"; startPage?: "home" | "live" | "movies" | "series"; homeOrder?: string[]; homeHide?: string[]; nextBanner?: boolean; autoNext?: boolean; noAutoShows?: string[]; playerHide?: string[]; playerSize?: "small" | "normal" | "large"; playerBar?: "red" | "ivory"; meta?: ProviderCfg[]; metaMatch?: Record<string, MetaMatch>; logoMatch?: Record<string, string>; sharedMeta?: boolean; metaPosters?: boolean; autoMeta?: boolean; unmatched?: Record<string, string>; mcpAccess?: Record<string, McpAccess>; mcpDevices?: Record<string, McpDevice>; groupMedia?: boolean; groupLive?: boolean; notifyOff?: boolean; errorUpload?: boolean; notify?: { episodes?: boolean }; subs?: SubsCfg }

/** Where the categories of Movies, Shows and Live are when nobody chose: down the side in Spotlight (as in the TV app), a bar in the other layouts. */
export const catNavOf = (s: Settings) => s.catNav ?? (s.layout === "spotlight" ? "sidebar" : "bar")

const COLORS = ["#7c5cff", "#ef4444", "#10b981", "#f59e0b", "#06b6d4", "#ec4899"]
const empty = (): PData => ({ favs: [], recents: [], progress: {}, lists: [] })
const uid = () => Math.random().toString(36).slice(2, 9)

interface S {
  profiles: Profile[]
  profileId: string | null
  sources: Source[]
  sourceId: string | null
  sourceFilter: string[] // [] = All; this device's own, kept over launches under Spotlight only (the bar shows it on every page)
  catFilter: { movie: string[]; series: string[] } // session only; picked categories per browse page
  moreFilter: { movie: More; series: More } // session only; watch state / decade / rating per browse page
  data: Record<string, PData>
  settings: Settings
  addProfile: (name: string, pin?: string, icon?: string) => void
  updateProfile: (id: string, p: Partial<Profile>) => void
  removeProfile: (id: string) => void
  setProfile: (id: string | null) => void
  addSource: (s: Omit<Source, "id">) => Source
  removeSource: (id: string) => void
  setSource: (id: string) => void
  updateSource: (id: string, p: Partial<Omit<Source, "id">>) => void
  moveSource: (id: string, dir: -1 | 1) => void // priority order
  setSourceFilter: (ids: string[]) => void
  setCatFilter: (kind: "movie" | "series", cats: string[]) => void
  setMoreFilter: (kind: "movie" | "series", f: More) => void
  toggleFav: (id: string) => void
  saveList: (name: string, items?: string[]) => void
  removeList: (name: string) => void
  toggleListChannel: (name: string, id: string) => void
  toggleLock: (key: string) => void
  pushRecent: (id: string) => void
  setProgress: (id: string, pos: number, dur: number, series?: string, more?: boolean) => void
  markSeen: (entries: { id: string; dur?: number }[], seen: boolean) => void
  pullProgress: (list: Watch[]) => void
  setSettings: (p: Partial<Settings>) => void
}

const upd = (s: S, f: (d: PData) => PData) => {
  const p = s.profileId
  return p ? { data: { ...s.data, [p]: f(s.data[p] ?? empty()) } } : {}
}

/** localStorage for zustand persist, written lazily: persist rewrites the WHOLE state (every profile's progress, matches, sources) on each
    set(), and playback saves progress every 10 s, the metadata queue a title at a time. The JSON is built and written after a 1 s lull,
    at once when the app is hidden or closed. */
export function lazyStorage<T>(): PersistStorage<T> {
  const pend = new Map<string, unknown>()
  let timer = 0
  const flush = () => {
    clearTimeout(timer)
    timer = 0
    for (const [k, v] of pend) try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { logError(e, { kind: "storage", ctx: `Save ${k}` }) } // full / private mode
    pend.clear()
  }
  if (typeof document !== "undefined") {
    addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush() })
  }
  return {
    getItem: (k) => (pend.has(k) ? pend.get(k) : JSON.parse(localStorage.getItem(k) ?? "null")) as ReturnType<PersistStorage<T>["getItem"]>,
    setItem: (k, v) => { pend.set(k, v); timer ||= window.setTimeout(flush, 1000) }, // within 1 s of the first change, however busy
    removeItem: (k) => { pend.delete(k); localStorage.removeItem(k) },
  }
}

export const useApp = create<S>()(
  persist(
    (set) => ({
      profiles: [{ id: "p1", name: translate({ en, ar }, resolveLang("auto", typeof navigator === "undefined" ? "en" : navigator.language), "common.me"), color: COLORS[0], locked: [] }],
      profileId: null,
      sources: [],
      sourceId: null,
      sourceFilter: [],
      catFilter: { movie: [], series: [] },
      moreFilter: { movie: {}, series: {} },
      data: {},
      settings: { proxy: "", proxyStreams: false, liveExt: "m3u8", tvScale: 1, trackHistory: true, accountChoice: "unset", theme: "system", layout: DEFAULT_LAYOUT, motion: isTv ? "reduced" : "full", sourceBadges: true, language: "auto" },
      addProfile: (name, pin, icon) =>
        set((s) => ({ profiles: [...s.profiles, { id: uid(), name, pin, icon, color: COLORS[s.profiles.length % COLORS.length], locked: [] }] })),
      updateProfile: (id, p) => set((s) => ({ profiles: s.profiles.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      removeProfile: (id) => set((s) => ({ profiles: s.profiles.filter((x) => x.id !== id), profileId: s.profileId === id ? null : s.profileId })),
      setProfile: (id) => {
        try { id ? sessionStorage.setItem("iptv-profile", id) : sessionStorage.removeItem("iptv-profile") } catch { /* private mode */ }
        set({ profileId: id })
      },
      addSource: (src) => {
        const s = { ...src, id: uid(), enabled: src.enabled ?? true }
        set((st) => ({ sources: [...st.sources, s], sourceId: s.id }))
        return s
      },
      removeSource: (id) =>
        set((s) => {
          const sources = s.sources.filter((x) => x.id !== id)
          return { sources, sourceId: s.sourceId === id ? (sources[0]?.id ?? null) : s.sourceId, sourceFilter: s.sourceFilter.filter((x) => x !== id) }
        }),
      setSource: (id) => set({ sourceId: id }),
      updateSource: (id, p) => set((s) => ({ sources: s.sources.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      moveSource: (id, dir) =>
        set((s) => {
          const a = [...s.sources], i = a.findIndex((x) => x.id === id), j = i + dir
          if (i < 0 || j < 0 || j >= a.length) return {}
          ;[a[i], a[j]] = [a[j], a[i]]
          return { sources: a }
        }),
      setSourceFilter: (ids) => set({ sourceFilter: ids }),
      setCatFilter: (kind, cats) => set((s) => ({ catFilter: { ...s.catFilter, [kind]: cats } })),
      setMoreFilter: (kind, f) => set((s) => ({ moreFilter: { ...s.moreFilter, [kind]: f } })),
      toggleFav: (id) => set((s) => upd(s, (d) => ({ ...d, favs: d.favs.includes(id) ? d.favs.filter((x) => x !== id) : [id, ...d.favs] }))),
      saveList: (name, items = []) => set((s) => upd(s, (d) => {
        const lists = d.lists ?? []
        return { ...d, lists: lists.some((l) => l.name === name) ? lists.map((l) => (l.name === name ? { ...l, items } : l)) : [...lists, { name, items }] }
      })),
      removeList: (name) => set((s) => upd(s, (d) => ({ ...d, lists: (d.lists ?? []).filter((l) => l.name !== name) }))),
      toggleListChannel: (name, id) => set((s) => upd(s, (d) => ({
        ...d, lists: (d.lists ?? []).map((l) => (l.name === name ? { ...l, items: l.items.includes(id) ? l.items.filter((x) => x !== id) : [...l.items, id] } : l)),
      }))),
      toggleLock: (key) =>
        set((s) => ({
          profiles: s.profiles.map((p) =>
            p.id === s.profileId ? { ...p, locked: p.locked.includes(key) ? p.locked.filter((k) => k !== key) : [...p.locked, key] } : p,
          ),
        })),
      pushRecent: (id) => set((s) => upd(s, (d) => ({ ...d, recents: [id, ...d.recents.filter((x) => x !== id)].slice(0, 40) }))),
      // an episode also writes the series entry (last episode wins) so Continue watching, which lists catalog items, can show the series;
      // a finished episode with more after it marks that entry `next`, so the show stays listed
      setProgress: (id, pos, dur, series, more) => set((s) => upd(s, (d) => {
        const p = { pos, dur, t: Date.now() }, sp = more && dur > 0 && pos / dur >= 0.95 ? { ...p, next: 1 as const } : p
        return { ...d, progress: { ...d.progress, [id]: p, ...(series ? { [series]: sp } : {}) } }
      })),
      // ponytail: "unseen" = position 0 (not a delete) so sync's last-writer-wins carries it and server resume is not re-seeded
      markSeen: (entries, seen) => set((s) => upd(s, (d) => {
        const progress = { ...d.progress }, t = Date.now()
        for (const e of entries) { const dur = progress[e.id]?.dur || e.dur || 1; progress[e.id] = { pos: seen ? dur : 0, dur, t } }
        return { ...d, progress }
      })),
      // server watch history (Plex/Jellyfin): replaces only an older local entry (same rule as sync); a series takes its newest episode, like setProgress
      pullProgress: (list) => set((s) => upd(s, (d) => {
        const progress = { ...d.progress }
        const put = (id: string, w: Watch) => { if ((progress[id]?.t ?? -1) < w.t) progress[id] = { pos: w.pos, dur: w.dur, t: w.t } }
        for (const w of list) { put(w.id, w); if (w.series) put(w.series, w) }
        return { ...d, progress }
      })),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
    }),
    {
      name: "iptv-app",
      version: 3,
      storage: lazyStorage(),
      // v2: the Spotlight redesign becomes everyone's layout once (Classic stays in Settings > Display); v3: the "googletv" layout was renamed "classic"
      migrate: (saved, v) => {
        const m = saved as { settings?: Partial<Omit<Settings, "layout">> & { layout?: string } }
        if (v < 2 && m.settings) m.settings.layout = DEFAULT_LAYOUT
        else if (v < 3 && m.settings?.layout === "googletv") m.settings.layout = "classic"
        return m as S
      },
      partialize: (s) => ({ ...s, profileId: undefined, sourceFilter: s.settings.layout === "spotlight" ? s.sourceFilter : undefined, catFilter: undefined, moreFilter: undefined }), // always re-pick profile on launch
      // the picked profile survives a refresh (sessionStorage) but a fresh launch asks again
      merge: (saved, cur) => {
        const m = { ...cur, ...(saved as object) } as S
        m.settings = { ...cur.settings, ...m.settings } // settings saved by older versions lack new keys
        if ((m.settings.layout as string) === "googletv") m.settings.layout = "classic" // renamed (a save written without the version bump)
        if (!LAYOUT_IDS.includes(m.settings.layout)) m.settings.layout = DEFAULT_LAYOUT // removed layouts
        const old = m.settings as Settings & { voice?: unknown; chat?: unknown }
        if (old.voice !== undefined || old.chat !== undefined) { // the removed assistant: its settings held API keys, its chats lived in IndexedDB
          delete old.voice; delete old.chat
          for (const p of m.profiles) void del(`chat:${p.id}`).catch(() => {})
        }
        let id: string | null = null
        try { id = sessionStorage.getItem("iptv-profile") } catch { /* ignore */ }
        m.catFilter = { movie: [], series: [] }
        m.moreFilter = { movie: {}, series: {} }
        return { ...m, profileId: m.profiles.some((p) => p.id === id) ? id : null }
      },
    },
  ),
)

export const useProfile = () => useApp((s) => s.profiles.find((p) => p.id === s.profileId) ?? null)
export const usePData = (): PData => useApp((s) => (s.profileId && s.data[s.profileId]) || EMPTY)
const EMPTY = empty()
const EMPTY_LISTS: LiveList[] = []
/** The picked profile's custom live lists (stable reference; empty array when there is none). */
export const useLists = (): LiveList[] => useApp((s) => (s.profileId && s.data[s.profileId]?.lists) || EMPTY_LISTS)
export const useSource = () => useApp((s) => s.sources.find((x) => x.id === s.sourceId) ?? null)
