import { startTransition, useCallback, useEffect, useState } from "react"
import { Clapperboard, Film, Tv } from "lucide-react"
import { Shell, TvButton, Empty, useCardFlags } from "@/components/tv/ui"
import { Card, Pill } from "@/components/gtv"
import type { Item } from "@/lib/types"
import { fmt, useT } from "@/lib/i18n"
import { isTv, useMode } from "@/lib/device"
import { useCatalog } from "@/lib/catalog"
import { useRoute } from "@/lib/nav"
import { useHomeData, type HomeRail } from "../home-data"
import { useLeft } from "../common/parts"
import { ChannelTile, Pane, Section, Split } from "./ui"

const FIRST = isTv ? 2 : 4 // sections painted on the first frame; the rest follow in a transition

type Flags = ReturnType<typeof useCardFlags>
function RailCells({ r, open, flags, left, isFav, toggleFav, mode }: { r: HomeRail; open: (i: Item, from?: Item[]) => void; flags: Flags; left: (i: Item) => string | undefined; isFav: (i: Item) => boolean; toggleFav: (i: Item) => void; mode: string }) {
  const onOpen = useCallback((i: Item) => open(i, r.items), [open, r.items])
  return (
    <div data-nav-group className="mo-cells">
      {r.items.map((i) => i.kind === "live"
        ? <ChannelTile key={i.id} item={i} fav={isFav(i)} onOpen={onOpen} onFav={toggleFav} mode={mode} />
        : <Card key={i.id} item={i} fluid pct={r.pct?.(i)} sub={r.pct ? left(i) : i.year ? fmt.digits(i.year) : undefined} onOpen={onOpen} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />)}
    </div>
  )
}

/** Nothing watched, saved or featured yet: three doors. */
function Welcome() {
  const t = useT()
  const go = useRoute((s) => s.reset)
  return (
    <div className="mo-welcome m-rise">
      <span className="mo-label">{t("mo.home.start")}</span>
      <h2 className="mo-title">{t("gtv.home.welcome")}</h2>
      <p className="mo-muted">{t("gtv.home.empty")}</p>
      <div data-nav-group className="mo-actions">
        <Pill variant="primary" data-autofocus onClick={() => go("live")} className="mo-btn"><Tv />{t("nav.live")}</Pill>
        <Pill onClick={() => go("movies")} className="mo-btn"><Film />{t("nav.movies")}</Pill>
        <Pill onClick={() => go("series")} className="mo-btn"><Clapperboard />{t("nav.shows")}</Pill>
      </div>
    </div>
  )
}

function SkelHome() {
  return (
    <div aria-hidden className="mo-sec">
      <div className="mo-sec-head"><div className="skel h-4 w-40" /></div>
      <div className="mo-cells">{Array.from({ length: 16 }, (_, i) => <div key={i}><div className="skel aspect-[2/3] w-full" /><div className="skel mt-2 h-3 w-3/4" /></div>)}</div>
    </div>
  )
}

/**
 * Mosaic Home: no hero. The wall is cut into numbered sections (Continue watching, Watchlist, Your channels, Recently added, then every category
 * Home shows), each a hairline grid of small tiles; the pane beside it describes the focused / hovered tile (at rest: the first featured pick).
 */
export default function Home() {
  const t = useT()
  const h = useHomeData()
  const left = useLeft()
  const flags = useCardFlags()
  const mode = useMode()
  const byId = useCatalog((s) => s.byId)
  const [pin, setPin] = useState<string>()
  const ready = h.status === "ready"
  const rails = h.rails.filter((r) => r.items.length)
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (!ready || all) return
    const id = requestAnimationFrame(() => startTransition(() => setAll(true)))
    return () => cancelAnimationFrame(id)
  }, [ready, all])
  const shown = all ? rails : rails.slice(0, FIRST)
  const empty = !h.featured.length && !rails.length
  const item = (pin ? byId.get(pin) : undefined) ?? h.featured[0]?.item

  return (
    <Shell page="home" title={h.sourceName ?? t("nav.home")}>
      {h.status === "loading" && (
        <div role="status" aria-label={h.msg} className="h-full overflow-hidden"><SkelHome /><SkelHome /><div className="sr-only">{h.msg}</div></div>
      )}
      {h.status === "error" && (
        <Empty><div className="flex flex-col items-center gap-4"><div className="text-destructive">{h.msg}</div>
          <div className="flex gap-3"><TvButton onClick={h.retry}>{t("gtv.home.retry")}</TvButton><TvButton variant="secondary" onClick={h.changeSource}>{t("gtv.home.changeSource")}</TvButton></div></div></Empty>
      )}
      {ready && (empty ? <Welcome /> : (
        <Split onPin={setPin} pane={<Pane item={item} queue={h.live} />}>
          <div className="mo-scroll under-top under-bottom">
            {shown.map((r, n) => (
              <Section key={r.key} n={n + 1} title={r.title} count={fmt.plural("mo.count.titles", r.items.length)} onSeeAll={r.seeAll}>
                <RailCells r={r} open={h.open} flags={flags} left={left} isFav={h.isFav} toggleFav={h.toggleFav} mode={mode} />
              </Section>
            ))}
          </div>
        </Split>
      ))}
    </Shell>
  )
}
