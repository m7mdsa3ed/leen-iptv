import { useLayoutEffect } from "react"
import { useApp } from "@/lib/store"
import { DEFAULT_LAYOUT, type LayoutId } from "@/lib/layouts"
import type { LayoutDef } from "./types"
import "./common/shared.css" // rules every layout uses (episode rows, captioned actions, card captions)
import spotlight from "./spotlight"
import classic from "./classic"
import cinema from "./cinema"
import mosaic from "./mosaic"
import channel from "./channel"
import kids from "./kids"
import lite from "./lite"
import reel from "./reel"

export type { LayoutDef, ShellProps } from "./types"
export const LAYOUT_DEFS: Record<LayoutId, LayoutDef> = { spotlight, classic, cinema, mosaic, channel, kids, lite, reel }

export const useLayoutId = (): LayoutId => useApp((s) => { return s.settings.layout in LAYOUT_DEFS ? s.settings.layout : DEFAULT_LAYOUT }) // saved ids of removed/renamed layouts fall back
export const useLayoutDef = (): LayoutDef => LAYOUT_DEFS[useLayoutId()]

/** Keeps html[data-layout] in sync (call once, from App). */
export function useLayoutAttr() {
  const id = useLayoutId()
  useLayoutEffect(() => { document.documentElement.dataset.layout = id }, [id])
}
