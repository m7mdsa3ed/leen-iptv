import { useEffect, useRef } from "react"
import { ChevronsRight, LockOpen, SkipForward, Sun, Volume2 } from "lucide-react"
import { useT } from "@/lib/i18n"
import { Chip, IconBtn, Sheet } from "./ui"
import { SHORTCUTS } from "./use-keys"
import type { GestureHud } from "./use-gestures"
import type { P } from "./use-player"
import { mmss } from "./util"

/** Skip intro / credits / recap... (or Next episode over the credits): floats bottom end, above the dock. On TV it takes focus as it
    appears while nothing else has it, so OK skips; it goes away by itself once the playhead leaves the marker. */
export function SkipButton({ p, tv }: { p: P; tv: boolean }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const s = p.skip
  const key = s && !s.marker!.guess ? `${s.marker!.kind}${s.marker!.start}` : "" // the guess never grabs focus: OK stays play / pause
  useEffect(() => {
    if (!tv || !key) return
    const id = requestAnimationFrame(() => {
      const a = document.activeElement as HTMLElement | null
      if (!a || a === document.body || !a.closest(".pl-root")) ref.current?.querySelector<HTMLElement>("[data-nav]")?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id)
  }, [key, tv])
  if (!s?.marker) return null
  const label = s.next ? t("player.nextEpisode") : t(`player.skip.${s.marker.kind}`)
  return (
    <div ref={ref} data-skip className="m-rise">
      <Chip className="pl-skip" icon={s.next ? <SkipForward className="fill-current" /> : <ChevronsRight className="rtl-flip" />} onClick={() => { s.skip(); p.poke() }}>{label}</Chip>
    </div>
  )
}

/** The level / seek offset while a touch drag lasts, in the middle of the picture. */
export function GestureOsd({ hud }: { hud: GestureHud }) {
  if (!hud) return null
  const Icon = hud.kind === "bright" ? Sun : Volume2
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-[18%] z-[6] -translate-x-1/2">
      <div dir="ltr" data-ltr className="pl-osd flex min-w-40 items-center gap-3 px-5 py-3">
        {hud.kind === "seek"
          ? <span className="pl-num text-[length:var(--pl-fs-l)] font-semibold">{hud.value < 0 ? "-" : "+"}{mmss(Math.abs(hud.value))}</span>
          : <>
            <Icon className="size-6 flex-none" />
            <span className="pl-track flex-1"><span className="pl-fill" style={{ transform: `scaleX(${hud.value})` }} /></span>
          </>}
      </div>
    </div>
  )
}

/** Touch controls lock: while locked nothing but this button reacts; a tap shows it for a moment. */
export function LockOverlay({ p }: { p: P }) {
  const t = useT()
  if (!p.locked) return null
  return (
    <div className="absolute inset-0 z-20" onClick={() => p.poke()}>
      <div data-on={p.chrome ? "" : undefined} className="pl-layer absolute start-[var(--gx)] top-1/2 -translate-y-1/2">
        <IconBtn size="lg" label={t("player.unlock")} onClick={(e) => { e.stopPropagation(); p.lock(false) }}><LockOpen /></IconBtn>
      </div>
    </div>
  )
}

/** Keyboard shortcuts (`?`), a sheet over the video. */
export function HelpSheet({ p }: { p: P }) {
  const t = useT()
  const rows = SHORTCUTS.filter(([, key, w]) => (w === "both" || (w === "live") === p.live) && (key !== "player.tab.info" || p.shows("info")))
  return (
    <Sheet side="bottom" label={t("player.help.title")} onClose={p.closeLayer} head={<h2 className="pl-title pl-trunc min-w-0 flex-1">{t("player.help.title")}</h2>}>
      <div className="pl-sheet-body no-scrollbar">
        <dl className="grid grid-cols-1 gap-x-10 gap-y-2.5 text-[length:var(--pl-fs-s)] sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(([k, key]) => (
            <div key={k + key} className="flex items-center gap-4">
              <dt dir="ltr" className="pl-kbd shrink-0">{k}</dt>
              <dd className="text-[var(--pl-fg-2)]">{t(key)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Sheet>
  )
}
