import { useCallback, useEffect, useRef, useState } from "react"
import { BANNER_MS, HIDE_MS } from "./util"

/** What covers the video: nothing, the tabbed panel, the live channel list, the keyboard shortcuts, or the streams to pick from. Exactly one at a time. */
export type Layer = "none" | "panel" | "channels" | "help" | "streams"
export type Tab = "episodes" | "av" | "playback" | "info"

/**
 * What is on screen (no playback in here):
 *  - chrome: title + scrubber + chips, auto-hidden after HIDE_MS unless held (paused, a layer, an error), scrubbing or hovered
 *  - layer: one of Layer
 *  - banner: the title / channel banner after a change of item, for BANNER_MS
 *  - locked: touch controls lock (a tap only shows the unlock button)
 */
export function useView(o: { itemId: string; episode: boolean; hold: boolean; err: boolean }) {
  const [chrome, setChrome] = useState(true)
  const [layer, setLayerState] = useState<Layer>("none")
  const [tab, setTab] = useState<Tab>(o.episode ? "episodes" : "av")
  const [banner, setBanner] = useState(true)
  const [locked, setLocked] = useState(false)
  const layerRef = useRef<Layer>("none")
  const setLayer = (l: Layer) => { layerRef.current = l; setLayerState(l) }
  const hideT = useRef(0), bannerT = useRef(0)
  const hover = useRef(false), scrubbing = useRef(false)
  const hold = useRef(false)
  hold.current = o.hold || layer !== "none" || o.err
  const idle = useCallback(() => {
    if (hold.current || hover.current || scrubbing.current) return
    setChrome(false)
    const a = document.activeElement as HTMLElement | null
    if (!a?.closest("[data-next],[data-skip],[data-modal]")) a?.blur() // the Next card, Skip and dialogs keep the D-pad
  }, [])
  /** Show the chrome and restart its countdown. */
  const poke = useCallback(() => {
    if (layerRef.current !== "none") return
    setChrome(true)
    clearTimeout(hideT.current)
    hideT.current = window.setTimeout(idle, HIDE_MS)
  }, [idle])
  const hide = () => { clearTimeout(hideT.current); setChrome(false); (document.activeElement as HTMLElement | null)?.blur() }
  useEffect(() => { if (chrome && !hold.current) poke() }, [o.hold, layer]) // eslint-disable-line react-hooks/exhaustive-deps -- also on mount: the chrome up at start hides by itself
  const showBanner = useCallback(() => { setBanner(true); clearTimeout(bannerT.current); bannerT.current = window.setTimeout(() => setBanner(false), BANNER_MS) }, [])
  useEffect(() => { showBanner() }, [o.itemId, showBanner])
  useEffect(() => () => { clearTimeout(hideT.current); clearTimeout(bannerT.current) }, [])
  useEffect(() => { if (o.err) setLayer("none") }, [o.err])

  /** Open the panel on a tab (default: the last one, else the most useful one for this kind). */
  const openPanel = (to?: Tab) => {
    if (o.err) return
    clearTimeout(hideT.current)
    setTab(to ?? (tab === "episodes" && !o.episode ? "av" : tab))
    setLayer("panel"); setChrome(false)
  }
  const openLayer = (l: Exclude<Layer, "none" | "panel">) => { if (o.err) return; clearTimeout(hideT.current); setLayer(l); setChrome(false) }
  /** Close the layer; the chrome comes back on the control that opened it (TV) or simply comes back (pointer). */
  const closeLayer = () => { if (layerRef.current === "none") return; setLayer("none"); poke() }
  const lock = (on: boolean) => { setLocked(on); if (on) hide(); else poke() }

  return { chrome, layer, tab, setTab, banner, showBanner, hover, scrubbing, poke, hide, openPanel, openLayer, closeLayer, locked, lock }
}
