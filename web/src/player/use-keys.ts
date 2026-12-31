import { useEffect } from "react"
import { isTv } from "@/lib/device"
import { dialogOutside, KEY, navState } from "@/lib/nav"
import { saverOn } from "@/components/tv/screensaver"
import { SPEEDS } from "./prefs"
import type { P } from "./use-player"
import { fsEl } from "./util"

const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
const active = () => document.activeElement as HTMLElement | null
const FRAME = 1 / 25

/** The desktop shortcuts, shown by `?` (help.tsx) and in the Info tab. [keys, i18n key, live | vod | both]. */
export const SHORTCUTS: [string, string, "live" | "vod" | "both"][] = [
  ["Space / K", "player.help.playPause", "both"],
  ["\u2190 \u2192", "player.help.seek", "vod"],
  ["J / L", "player.help.seek10", "vod"],
  ["0-9", "player.help.percent", "vod"],
  ["Home / End", "player.help.ends", "vod"],
  [", .", "player.help.frame", "vod"],
  ["< >", "player.help.speed", "vod"],
  ["\u2191 \u2193", "player.help.volume", "vod"],
  ["\u2191 \u2193", "player.help.channelUpDown", "live"],
  ["0-9", "player.help.channel", "live"],
  ["Backspace", "player.help.recall", "live"],
  ["R", "player.help.startOver", "live"],
  ["M", "player.help.mute", "both"],
  ["V", "player.help.subs", "both"],
  ["S", "player.av", "both"],
  ["N / Shift+P", "player.help.nextPrev", "vod"],
  ["C", "player.channels", "live"],
  ["Z", "player.help.zoom", "both"],
  ["F", "player.help.fullscreen", "both"],
  ["P", "player.help.pip", "both"],
  ["I", "player.tab.info", "both"],
  ["?", "player.help.help", "both"],
  ["Esc", "player.help.back", "both"],
]

/**
 * Remote and keyboard, in the capture phase (before the app's spatial nav). One rule set per screen state:
 *
 *  clean video (nothing focusable on screen: the app's nav is locked)
 *    VOD   OK play/pause · Left/Right ramp seek on the scrubber (preview, jumps when the key rests) · Up or Info: controls · Down: panel
 *    live  Up/Down or CH+/CH-: zap · Left/Right: channel list · OK or Info: controls · 0-9: channel number
 *  controls up      the D-pad moves between them (scrubber: Left/Right ramp, OK jumps / plays); Down from the chips opens the panel there
 *  Skip / Next up   they hold focus; OK presses them
 *  panel / channels / help   the D-pad moves inside; Up from the panel's tabs closes it; Back closes it
 *  always           Back = one layer back (pending seek, panel, controls, then leave: playback stops) · Play/Pause/Stop/FF/RW · Red
 *                   favorite · Green audio & subtitles · Yellow picture size · Blue: start over (live catch-up) / subtitles on-off
 *  desktop          SHORTCUTS
 */
export function useKeys(p: P & { root: () => HTMLElement | null }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialogOutside(".pl-root") || saverOn()) return // a PIN prompt, keyboard, trailer... over the player owns the keys, and so does the screen saver
      const k = e.keyCode
      const take = () => { e.preventDefault(); e.stopPropagation() }

      /* Back: peel one layer */
      if (k === KEY.back || k === KEY.esc || (k === KEY.bksp && isTv && !typing(e))) {
        take()
        if (p.pend !== null) p.cancelSeek()
        else if (p.layer !== "none") p.closeLayer()
        else if (p.locked) p.lock(false)
        else if (!isTv && fsEl()) p.toggleFs()
        else if (p.E.err) p.leave()
        else if (p.nextOn) p.nu.cancel()
        else if (p.chrome && (isTv || k !== KEY.esc)) p.hide()
        else p.leave() // the page closes and playback stops (host.tsx)
        return
      }

      /* media + colour keys, any state */
      if (k === KEY.play) return take(), p.play()
      if (k === KEY.pause) return take(), p.pause()
      if (k === KEY.stop) return take(), p.stop()
      if (k === KEY.ff) { take(); if (p.live) return; p.rampSeek(1); p.poke(); return focusSeek(p.root()) }
      if (k === KEY.rw) { take(); if (p.live) return p.canStartOver && p.startOver(); p.rampSeek(-1); p.poke(); return focusSeek(p.root()) }
      if (k === KEY.red) return take(), p.toggleFav()
      if (k === KEY.green) return take(), p.openPanel("av")
      if (k === KEY.blue) return take(), p.live ? (p.shifted ? p.toLive() : p.canStartOver ? p.startOver() : p.openPanel("av")) : p.toggleSubs()
      if (k === KEY.yellow) return take(), p.cycleFit()
      if (k === KEY.info) return take(), p.layer === "none" && (p.chrome ? p.hide() : p.poke())

      /* a layer is open: the D-pad belongs to it */
      if (p.layer !== "none") {
        if (p.layer === "panel" && k === KEY.up && active()?.closest("[data-tabs]")) { take(); p.closeLayer() }
        return
      }

      /* live: zap and channel numbers whenever no layer is open */
      if (p.live && (k === KEY.chUp || k === KEY.chDown)) return take(), p.zap(k === KEY.chUp ? 1 : -1)
      if (p.live && k >= 48 && k <= 57 && !typing(e) && (isTv || !e.shiftKey)) return take(), p.digit(k - 48)

      /* desktop keyboard */
      if (!isTv && !typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const key = e.key.toLowerCase()
        const v = document.querySelector<HTMLVideoElement>(".pl-root video")
        if (k === 32 || key === "k") { take(); p.toggle(); return p.poke() }
        if (key === "f") return take(), p.toggleFs(p.root())
        if (key === "m") return take(), p.toggleMute()
        if (key === "p" && !e.shiftKey && p.canPip) return take(), p.togglePip()
        if (key === "p" && e.shiftKey && !p.live) return take(), p.prev()
        if (key === "n" && !p.live) return take(), p.next()
        if (key === "c" && p.live) return take(), p.openLayer("channels")
        if (key === "s") return take(), p.openPanel("av")
        if (key === "v") return take(), p.toggleSubs()
        if (key === "i" && p.shows("info")) return take(), p.openPanel("info")
        if (key === "z") return take(), p.cycleFit()
        if (key === "r" && p.live) return take(), p.shifted ? p.toLive() : p.startOver()
        if (e.key === "?") return take(), p.openLayer("help")
        if (k === KEY.bksp && p.live) return take(), p.recall()
        if (!p.live) {
          if (key === "j" || key === "l") { take(); p.seek(key === "j" ? -10 : 10); return p.poke() }
          if (k === KEY.left || k === KEY.right) { take(); p.seek((k === KEY.left ? -1 : 1) * (e.shiftKey ? 60 : 5)); return p.poke() }
          if (k >= 48 && k <= 57 && !e.shiftKey) { take(); p.seekTo((k - 48) / 10); return p.poke() }
          if (e.key === "Home") { take(); p.seekAt(0); return p.poke() }
          if (e.key === "End") { take(); p.seekAt(1e9); return p.poke() }
          if ((e.key === "," || e.key === ".") && v) { take(); if (!v.paused) p.pause(); v.currentTime = Math.max(0, v.currentTime + (e.key === "," ? -FRAME : FRAME)); return p.poke() }
          if (e.key === "<" || e.key === ">") {
            take()
            const i = (SPEEDS as readonly number[]).indexOf(p.speed)
            const n = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i + (e.key === ">" ? 1 : -1)))]
            p.setSpeed(n); p.fire("fast", `${n}x`)
            return p.poke()
          }
        }
        if (k === KEY.up || k === KEY.down) { take(); const d = k === KEY.up ? 1 : -1; if (p.live) p.zap(d); else p.setVolume((p.muted ? 0 : p.vol) + d * 0.05); return p.poke() }
        if (k === KEY.left || k === KEY.right) { take(); p.openLayer("channels"); return } // live
        p.poke()
        return
      }

      /* TV, a Skip / Next card holds focus: leave the keys to it (OK presses it) */
      const a = active()
      if (isTv && a?.closest("[data-skip],[data-next]") && p.layer === "none") {
        if (k === KEY.enter) return
        if (!p.chrome && (k === KEY.left || k === KEY.right) && a.closest("[data-skip]")) { take(); p.rampSeek(k === KEY.left ? -1 : 1); p.poke(); return focusSeek(p.root()) }
      }

      /* TV, clean video */
      if (navState.lock) {
        take()
        if (p.live) {
          if (k === KEY.up || k === KEY.down) return p.zap(k === KEY.up ? 1 : -1)
          if (k === KEY.left || k === KEY.right) return p.openLayer("channels")
          return p.poke() // OK / anything else: the controls
        }
        if (k === KEY.left || k === KEY.right) { p.rampSeek(k === KEY.left ? -1 : 1); p.poke(); return focusSeek(p.root()) } // a held key keeps ramping on the bar
        if (k === KEY.down) return p.openPanel()
        if (k === KEY.enter) return p.toggle(), p.poke()
        return p.poke()
      }

      /* TV, controls up */
      if (!p.nextOn) p.poke() // the Next card keeps its own focus; arrows there do not pull the controls over it
      if (a?.dataset.seek !== undefined && (k === KEY.left || k === KEY.right)) { take(); return p.rampSeek(k === KEY.left ? -1 : 1) }
      if (a?.dataset.seek !== undefined && k === KEY.enter) { take(); return p.pend !== null ? p.commitSeek() : p.toggle() }
      if (p.pend !== null && k !== KEY.left && k !== KEY.right) p.commitSeek() // moving off the bar keeps the chosen point
      if (k === KEY.down && a?.dataset.tabchip !== undefined) { take(); return a.dataset.tabchip === "channels" ? p.openLayer("channels") : p.openPanel(a.dataset.tabchip as never) }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  })
}

/** Focus the scrubber once the controls are on screen (the next frame). */
function focusSeek(root: HTMLElement | null) {
  requestAnimationFrame(() => root?.querySelector<HTMLElement>("[data-seek]")?.focus())
}
