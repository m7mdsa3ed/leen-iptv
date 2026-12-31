import { useEffect, useState } from "react"
import { Logo } from "@/components/tv/ui"
import { useDetail } from "@/layouts/hooks/use-detail"
import { fullArt } from "@/lib/art"
import { useCatalog } from "@/lib/catalog"
import { logQuiet } from "@/lib/errlog"
import { useT } from "@/lib/i18n"
import { torrentReady } from "@/lib/stremio/core-pure"
import { Spinner } from "./indicators"
import type { P } from "./use-player"

/* The wait for a picture, as the TV app's draw_loading: before the first frame the title's art, dimmed, and in the middle its logo
   (a channel's own) breathing; without one, the spinner and the name. A torrent's logo lights up from the left as it comes in. */

/** How near the torrent behind `link` is to starting, asked every second. undefined: not a torrent, or its server does not let this
    page read it (it answers only Stremio's sites unless run with NO_CORS=1). */
function useTorrentReady(link: string) {
  const [ready, setReady] = useState<number>()
  useEffect(() => {
    setReady(undefined)
    if (!link) return
    let live = true, timer = 0
    const ask = async () => {
      const r = await fetch(`${link.split("?")[0]}/stats.json`)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const stats = await r.json()
      if (!live) return
      setReady(torrentReady(stats))
      timer = window.setTimeout(next, 1000)
    }
    const next = () => void ask().catch(logQuiet("Torrent server stats", "network"))
    next()
    return () => { live = false; clearTimeout(timer) }
  }, [link])
  return ready
}
export function Loading({ p }: { p: P }) {
  const t = useT()
  // an episode goes by its show's art
  const series = useCatalog((s) => (p.item.series ? s.byId.get(p.item.series) : undefined))
  const D = useDetail(p.live ? "" : series?.id ?? p.item.id)
  const [ready, setReady] = useState<string>()
  const fill = useTorrentReady(p.E.buf && !p.E.err && p.S.stream.torrent ? p.S.stream.url : "")
  if (!p.E.buf || p.E.err) return null
  const started = p.E.started
  const logo = p.live ? undefined : D.logo
  const bare = p.stopped || p.layer === "panel" // something else is up: only the spinner
  const art = started || p.live ? undefined : fullArt(D.meta?.backdrop ?? p.item.backdrop)
  return (
    <>
      {art && <img src={art} alt="" className="pointer-events-none absolute inset-0 size-full object-cover opacity-40" />}
      {!bare && (p.live || (logo && ready === logo)) ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status" aria-label={t("player.loading")}>
          {p.live ? <span className="pl-load pl-load-tile"><Logo item={p.item} className="size-full p-2" /></span>
            : fill === undefined ? <img src={logo} alt={p.item.name} className="pl-load pl-load-logo" />
            : (
              <span className="pl-load relative">
                <img src={logo} alt={p.item.name} className="pl-load-logo opacity-20" />
                <img src={logo} alt="" className="pl-load-logo absolute inset-0 transition-[clip-path] duration-300" style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }} />
              </span>
            )}
        </div>
      ) : <Spinner title={p.item.name} started={started} label={t("player.loading")} />}
      {logo && ready !== logo && <img src={logo} alt="" onLoad={() => setReady(logo)} className="hidden" />}
    </>
  )
}
