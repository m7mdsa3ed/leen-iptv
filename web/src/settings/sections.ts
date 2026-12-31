import type { ComponentType } from "react"
import { t, useT } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { Bell, Captions, Image, Info, Layers, LayoutGrid, Mic, MoonStar, Palette, Play, Puzzle, ScrollText, Sparkles, UserRound, type LucideIcon } from "lucide-react"
import AccountSection from "./sections/account"
import AssistantSection from "./sections/assistant"
import SaverSection from "./sections/saver"
import SourcesSection from "./sections/sources"
import StremioSection from "./sections/stremio"
import AppearanceSection from "./sections/appearance"
import BrowsingSection from "./sections/browsing"
import PlaybackSection from "./sections/playback"
import SubtitlesSection from "./sections/subtitles"
import MetadataSection from "./sections/metadata"
import FixesSection from "./sections/fixes"
import NotificationsSection from "./sections/notifications"
import AboutSection from "./sections/about"
import LogsSection from "./sections/logs"

export type SectionKey = "account" | "sources" | "stremio" | "appearance" | "browsing" | "playback" | "subtitles" | "saver" | "metadata" | "fixes" | "notifications" | "assistant" | "about" | "logs"
export type SectionGroup = "account" | "library" | "playback" | "display" | "system"
export type SectionDef = { key: SectionKey; group: SectionGroup; parent?: SectionKey; children?: SectionDef[]; title: string; icon: LucideIcon; description: string; Component: ComponentType }
/** The TV app's groups (tv/crates/leen/src/screens/settings.rs, `GROUPS`): who you are, what you watch, how it plays, how it looks, the device. Members come from each section's `group`, in SECTIONS order. */
export const SECTION_GROUPS: { key: SectionGroup; title: string }[] = [
  { key: "account", title: "settings.group.account" },
  { key: "library", title: "settings.group.library" },
  { key: "playback", title: "settings.group.playback" },
  { key: "display", title: "settings.group.display" },
  { key: "system", title: "settings.group.system" },
]

/**
 * The same sections and rows as the TV app's, in its order: an option is in both apps or in neither. A page under a section (`parent`) has no tile, no place in a
 * sidebar and no row: the bell opens Notifications, an error's page goes back to Logs, and Language and look is reached by its address alone. Back goes to the parent.
 */
const def = (key: SectionKey, group: SectionGroup, icon: LucideIcon, Component: ComponentType, parent?: SectionKey): SectionDef => ({
  key, group, icon, Component, parent,
  get title() { return t(`settings.sec.${key}`) }, // getters: read the language at call time
  get description() { return t(`settings.sec.${key}.desc`) },
})

export const SECTIONS: SectionDef[] = [
  def("account", "account", UserRound, AccountSection),
  def("sources", "library", Layers, SourcesSection),
  def("stremio", "library", Puzzle, StremioSection, "sources"),
  def("metadata", "library", Sparkles, MetadataSection),
  def("fixes", "library", Image, FixesSection),
  def("playback", "playback", Play, PlaybackSection),
  def("subtitles", "playback", Captions, SubtitlesSection),
  def("browsing", "display", LayoutGrid, BrowsingSection),
  def("appearance", "display", Palette, AppearanceSection, "browsing"),
  def("saver", "display", MoonStar, SaverSection),
  def("assistant", "system", Mic, AssistantSection),
  def("about", "system", Info, AboutSection),
  def("notifications", "system", Bell, NotificationsSection, "about"),
  def("logs", "system", ScrollText, LogsSection, "about"),
]
export const groupedSections = () => SECTION_GROUPS.map((g) => ({ ...g, title: t(g.title), sections: SECTIONS.filter((s) => s.group === g.key && !s.parent) }))

/**
 * Selected-section helpers. Every settings screen is one route (`#/settings/<sec>`): the layout wraps the section in its
 * outlet, and the sidebar (or the mobile list) points at it. `open` = the section in the URL, null = the list alone;
 * an unknown one falls back to the first section, so a stale link still lands somewhere sensible.
 */
/** Sections that are part of another one now: an old link still lands on what it was for. */
const MOVED: Record<string, SectionKey> = { device: "browsing", profiles: "account", history: "playback" }

export function useSettingsNav() {
  const raw = useRoute((s) => s.stack[s.stack.length - 1].p?.sec) as string | undefined
  const sec = (raw && MOVED[raw]) ?? raw
  const replace = useRoute((s) => s.replace)
  useT() // re-render on language change (section titles are getters)
  const known = SECTIONS.some((s) => s.key === sec)
  const current = SECTIONS.find((s) => s.key === sec) ?? SECTIONS[0]
  const parent = current.parent ? SECTIONS.find((s) => s.key === current.parent) ?? null : null
  return {
    sections: SECTIONS, groups: groupedSections(), open: known ? current.key : null, key: current.key, section: current, parent,
    select: (k: SectionKey) => { if (k !== current.key || !known) replace("settings", { sec: k }) },
    // "up one level": a child section goes back to its parent, anything else to the list
    close: () => replace("settings", parent ? { sec: parent.key } : undefined),
  }
}
