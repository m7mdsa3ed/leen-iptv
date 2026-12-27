import { useMemo } from "react"
import { Clapperboard, Film, Tv } from "lucide-react"
import { Shell, TvButton, Empty } from "@/components/tv/ui"
import { Pill } from "@/components/gtv"
import { useT } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import type { Item } from "@/lib/types"
import { useHomeData } from "../home-data"
import { Stage, StageSkel, useReel, type ReelRow } from "./ui"

/** Nothing watched, saved or featured yet: three doors. */
function Welcome() {
  const t = useT()
  const go = useRoute((s) => s.reset)
  return (
    <div className="rl-empty m-rise">
      <span className="rl-label">{t("rl.home.start")}</span>
      <h2 className="rl-title">{t("gtv.home.welcome")}</h2>
      <p className="text-base text-muted-foreground">{t("gtv.home.empty")}</p>
      <div data-nav-group className="flex flex-wrap justify-center gap-3">
        <Pill variant="primary" data-autofocus="" onClick={() => go("live")} className="rl-play"><Tv />{t("nav.live")}</Pill>
        <Pill onClick={() => go("movies")} className="rl-ghost"><Film />{t("nav.movies")}</Pill>
        <Pill onClick={() => go("series")} className="rl-ghost"><Clapperboard />{t("nav.shows")}</Pill>
      </div>
    </div>
  )
}

/**
 * Reel Home ("For you"): the whole screen is one title. The first row is the featured picks (each with its own kicker: Continue watching,
 * From your watchlist, Just added, Top pick), then every Home row in the user's order (Settings > Navigation): Continue, Watchlist, recent
 * channels, Recently added, the category rows. Left/Right walk the row, Up/Down change row (ui.tsx).
 */
export default function Home() {
  const t = useT()
  const h = useHomeData()
  const rows = useMemo<ReelRow[]>(() => [
    ...(h.featured.length ? [{ key: "picks", title: t("rl.home.picks"), items: h.featured.map((f) => f.item) }] : []),
    ...h.rails.map((r) => ({ key: r.key, title: r.title, items: r.items, seeAll: r.seeAll })),
  ], [h.featured, h.rails, t])
  const kick = useMemo(() => new Map(h.featured.map((f) => [f.item.id, f.kicker])), [h.featured])
  const reel = useReel(rows)
  const kicker = (i: Item) => (reel.row?.key === "picks" ? kick.get(i.id) : undefined)
  return (
    <Shell page="home" title={h.sourceName ?? t("nav.home")}>
      {h.status === "loading" && <div role="status" aria-label={h.msg}><StageSkel /><span className="sr-only">{h.msg}</span></div>}
      {h.status === "error" && (
        <Empty><div className="flex flex-col items-center gap-4"><div className="text-destructive">{h.msg}</div>
          <div className="flex gap-3"><TvButton onClick={h.retry}>{t("gtv.home.retry")}</TvButton><TvButton variant="secondary" onClick={h.changeSource}>{t("gtv.home.changeSource")}</TvButton></div></div></Empty>
      )}
      {h.status === "ready" && (reel.item
        ? <Stage reel={reel} acts={h} label={t("rl.home.label")} kicker={kicker} />
        : <Welcome />)}
    </Shell>
  )
}
