import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { create } from "zustand"
import { Check, EyeOff, Image, Info, ListPlus, MonitorPlay, Play, Plus, RotateCcw, Sparkles, Star, StarOff, Tv, X } from "lucide-react"
import { Pill } from "@/components/gtv"
import { askPin } from "@/components/tv/ui"
import { openListModal } from "@/components/tv/lists"
import { openLogoMatch, openMatch } from "@/components/tv/match"
import { pressed } from "@/lib/morph"
import { useLeave } from "@/lib/motion"
import { Glide } from "./glide"
import { useMode } from "@/lib/device"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { normalizeCfg } from "@/lib/meta"
import { markWatched, playNext } from "@/lib/play-next"
import { useNotify } from "@/lib/notify"
import { castSend, useCast, type CastRequest, type CastTarget } from "@/lib/sync"
import { inLibrary, setInLibrary } from "@/lib/stremio"
import { useApp } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import { focusFirst, useRoute } from "@/lib/nav"
import type { Item } from "@/lib/types"
import { mmss } from "@/player/util"

/** Long-press menu for a card (hold OK on TV, long-press / right-click elsewhere). Back or Cancel closes it.
    With `at` (Spotlight) it is the TV app's menu: a glass panel beside the card it is about, a bottom sheet on phones; else a centred dialog. */
export type MenuAct = { label: string; run: () => void; icon?: ReactNode }
/** What the menu tells about its title, above what can be done with it (an episode: it has no page of its own). */
type About = { facts: string[]; plot?: string; people: [string, string][] }
type Cur = { title: string; sub?: string; about?: About; acts: MenuAct[]; at?: DOMRect }
export const useCardMenu = create<{ cur: null | Cur }>(() => ({ cur: null }))
export const openMenu = (cur: Cur) => useCardMenu.setState({ cur })
export const openCardMenu = (item: Item, acts: MenuAct[]) => openMenu({ title: item.name, acts })
export const closeCardMenu = () => useCardMenu.setState({ cur: null })

/** Play on TV (Spotlight): the one TV that is on gets the title at once; with several a menu at `at` asks which. `tvs` is never empty. */
export function playOnTv(tvs: CastTarget[], title: string, req: CastRequest, at: DOMRect) {
  const send = async (tv: CastTarget) => {
    const ok = await castSend(tv.device_id, req)
    useNotify.getState().push({ title: tn(ok ? "nav.cast.sent" : "nav.cast.failed", { name: tv.device_name }) })
  }
  if (tvs.length === 1) void send(tvs[0])
  else openMenu({ title: tn("nav.menu.playOnTv"), sub: title, at, acts: tvs.map((tv) => ({ label: tv.device_name, icon: <Tv />, run: () => void send(tv) })) })
}

/** What can be done with a title or channel without opening its page (tv/crates/leen/src/screens/menu.rs). `open` plays a channel in the list it came from. */
function actsOf(i: Item, open: (i: Item) => void, rect: DOMRect): MenuAct[] {
  const s = useApp.getState()
  const d = s.profileId ? s.data[s.profileId] : undefined
  const profile = s.profiles.find((x) => x.id === s.profileId)
  const p = d?.progress[i.id]
  const live = i.kind === "live", series = i.kind === "series"
  const go = useRoute.getState().go
  const gated = (f: () => void) => async () => { if (!profile?.pin || !profile.locked.includes(`${i.kind}|${i.group}`) || (await askPin(profile.pin))) f() }
  const play = (start?: boolean) => gated(() => go("player", { queue: [i], index: 0, start }))
  const at = !live && !series && resumable(p) && !p!.next ? p!.pos : 0
  const seen = !!p && p.dur > 0 && p.pos / p.dur > 0.95
  const fav = !!d?.favs.includes(i.id)
  const hasTmdb = normalizeCfg(s.settings.meta).some((c) => c.id === "tmdb" && c.enabled && !!c.key)
  const media = s.sources.find((x) => x.id === i.id.split("|")[0])?.type
  const kept = media === "stremio" ? inLibrary(i) : null
  const tvs = useCast.getState().targets
  const out: (MenuAct | false)[] = [
    live && { label: tn("nav.menu.watch"), icon: <Tv />, run: () => open(i) },
    series && { label: tn("nav.menu.playNext"), icon: <Play />, run: gated(() => playNext(i)) },
    at > 0 && { label: tn("nav.menu.resumeAt", { time: mmss(at) }), icon: <Play />, run: play() },
    at > 0 && { label: tn("nav.menu.fromStart"), icon: <RotateCcw />, run: play(true) },
    !live && !series && !at && { label: tn("common.play"), icon: <Play />, run: play(seen) },
    // a show's card has none: which episode is only known once its episodes are loaded (its title page does it)
    !series && tvs.length > 0 && { label: tn("nav.menu.playOnTv"), icon: <MonitorPlay />, run: gated(() => playOnTv(tvs, i.name, { item_id: i.id, series_id: null, position: at || null }, rect)) },
    !live && { label: tn("nav.menu.details"), icon: <Info />, run: () => open(i) },
    { label: tn(fav ? "common.removeFav" : "common.addFav"), icon: fav ? <StarOff /> : <Star />, run: () => s.toggleFav(i.id) },
    live && { label: tn("nav.menu.lists"), icon: <ListPlus />, run: () => openListModal(i) },
    kept !== null && { label: tn(kept ? "source.stremio.removeLibrary" : "source.stremio.addLibrary"), icon: kept ? <X /> : <Plus />, run: () => setInLibrary(i, !kept) },
    !live && !series && { label: tn(seen ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched"), icon: seen ? <EyeOff /> : <Check />, run: () => markWatched(i, !seen) },
    !live && resumable(p) && { label: tn("common.removeContinue"), icon: <X />, run: () => s.markSeen([{ id: i.id }], false) },
    live && { label: tn("nav.menu.logo"), icon: <Image />, run: () => openLogoMatch(i) },
    !live && hasTmdb && media !== "plex" && media !== "jellyfin" && media !== "stremio" && { label: tn("hooks.detail.match"), icon: <Sparkles />, run: () => openMatch(i) },
  ]
  return out.filter(Boolean) as MenuAct[]
}

/** Opens the Spotlight menu for a title or channel beside `el`. */
export const openItemMenu = (i: Item, el: Element, open: (i: Item) => void) => {
  pressed(el)
  const at = el.getBoundingClientRect()
  openMenu({ title: i.name, sub: [i.year && fmt.digits(i.year), i.group].filter(Boolean).join(" · "), at, acts: actsOf(i, open, at) })
}

/** Long-press handler of a card. Spotlight: the full menu. Other layouts: only a card in progress (Continue watching) has one, to remove it; undefined = no menu. */
export function useItemMenu(item: Item, open: (i: Item) => void): ((el: Element) => void) | undefined {
  const t = useT()
  const spot = useApp((s) => s.settings.layout === "spotlight")
  const on = useApp((s) => { const p = s.profileId ? s.data[s.profileId]?.progress[item.id] : undefined; return resumable(p) })
  if (spot) return (el) => openItemMenu(item, el, open)
  return on ? () => openCardMenu(item, [{ label: t("common.removeContinue"), run: () => useApp.getState().markSeen([{ id: item.id }], false) }]) : undefined
}

/** iPhone and iPad send no contextmenu for a long press: raise it for anything marked [data-hold], and swallow the tap that follows. */
export function installTouchHold() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)
  if (!ios) return () => {}
  let timer = 0, x = 0, y = 0, fired = false
  const stop = () => clearTimeout(timer)
  const start = (e: TouchEvent) => {
    stop(); fired = false
    const el = (e.target as Element).closest?.("[data-hold]")
    if (!el || e.touches.length > 1) return
    x = e.touches[0].clientX; y = e.touches[0].clientY
    timer = window.setTimeout(() => { fired = true; el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })) }, 480)
  }
  const move = (e: TouchEvent) => { if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10) stop() }
  const end = (e: TouchEvent) => { stop(); if (fired) { fired = false; e.preventDefault() } }
  document.addEventListener("touchstart", start, { passive: true })
  document.addEventListener("touchmove", move, { passive: true })
  document.addEventListener("touchend", end, { passive: false })
  document.addEventListener("touchcancel", stop)
  return () => {
    document.removeEventListener("touchstart", start); document.removeEventListener("touchmove", move)
    document.removeEventListener("touchend", end); document.removeEventListener("touchcancel", stop)
  }
}

export function CardMenu() {
  const cur = useCardMenu((s) => s.cur)
  const t = useT()
  useEffect(() => { if (cur) requestAnimationFrame(focusFirst) }, [cur])
  if (!cur) return null
  if (cur.at) return <Beside cur={cur} at={cur.at} />
  return (
    <div data-modal role="dialog" aria-modal="true" aria-label={cur.title} className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4" onClick={(e) => e.target === e.currentTarget && closeCardMenu()}>
      <div data-dialog className="my-auto flex w-full max-w-[26rem] flex-col gap-3 rounded-[28px] bg-surface p-6 shadow-2xl">
        <div dir="auto" className="truncate text-center text-2xl font-semibold">{cur.title}</div>
        <div className="flex flex-col gap-3" data-nav-group>
          {cur.acts.map((a, n) => <Pill key={a.label} data-autofocus={n === 0 ? "" : undefined} variant={n === 0 ? "primary" : "tonal"} className="w-full" onClick={() => { closeCardMenu(); a.run() }}>{a.label}</Pill>)}
          <Pill className="w-full" onClick={closeCardMenu}>{t("common.cancel")}</Pill>
        </div>
      </div>
    </div>
  )
}

/** Beside its card on the side with room, kept on screen; it grows out of the card. Look: spotlight.css "hold menu". */
function Beside({ cur, at }: { cur: Cur; at: DOMRect }) {
  const mobile = useMode() === "mobile"
  const box = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useLeave(root)
  const [pos, setPos] = useState<{ left: number; top: number; origin: string }>()
  useLayoutEffect(() => {
    const el = box.current
    if (!el || mobile) return
    const w = el.offsetWidth, h = el.offsetHeight, W = window.innerWidth, H = window.innerHeight, gap = 14, m = 20
    const right = at.right + gap + w <= W - m, left = at.left - gap - w >= m
    const rtl = document.documentElement.dir === "rtl"
    const x = right && !(rtl && left) ? at.right + gap : left ? at.left - gap - w : Math.min(Math.max(at.right - w - 16, m), W - m - w) // neither: over the end of a wide row
    const y = Math.max(m, Math.min(at.top, H - m - h))
    const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v))
    setPos({ left: x, top: y, origin: `${clamp((at.left + at.right) / 2 - x, w)}px ${clamp((at.top + at.bottom) / 2 - y, h)}px` })
  }, [at, cur, mobile])
  return (
    <div ref={root} data-modal role="dialog" aria-modal="true" aria-label={cur.title} className="sp-hold-back m-fade" onClick={(e) => e.target === e.currentTarget && closeCardMenu()} onContextMenu={(e) => e.preventDefault()}>
      <div ref={box} role="menu" data-about={cur.about ? "" : undefined} className={mobile ? "sp-hold sp-glass m-rise" : "sp-hold sp-glass m-pop"} style={mobile ? undefined : pos ? { left: pos.left, top: pos.top, transformOrigin: pos.origin } : { visibility: "hidden" }}>
        <div className="sp-hold-head">
          <div dir="auto" className="sp-hold-title">{cur.title}</div>{cur.sub && <div dir="auto" className="sp-hold-sub">{cur.sub}</div>}
          {cur.about && cur.about.facts.length > 0 && <div className="sp-hold-facts">{cur.about.facts.map((f) => <bdi key={f}>{f}</bdi>)}</div>}
          {cur.about?.plot && <p dir="auto" className="sp-hold-plot">{cur.about.plot}</p>}
          {cur.about?.people.map(([k, v]) => <p key={k} className="sp-hold-people"><span>{k}</span> <bdi>{v}</bdi></p>)}
        </div>
        <div className="sp-hold-list">
        <Glide />
        {cur.acts.map((a, n) => (
          // closed at once: an act that opens the player freezes this page
          <button key={`${n}:${a.label}`} type="button" role="menuitem" data-nav data-pill data-autofocus={n === 0 ? "" : undefined} onClick={() => { flushSync(closeCardMenu); a.run() }} className="sp-hold-row">{a.icon}<span dir="auto" className="truncate">{a.label}</span></button>
        ))}
        </div>
      </div>
    </div>
  )
}
