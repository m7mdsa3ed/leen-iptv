import { startTransition, useCallback, useEffect, useState } from "react"
import { Clapperboard, Film, Tv } from "lucide-react"
import { TvButton, Empty, Shell, useCardFlags } from "@/components/tv/ui"
import { Card, Pill, SkelRail } from "@/components/gtv"
import type { Item } from "@/lib/types"
import { useT } from "@/lib/i18n"
import { isTv } from "@/lib/device"
import { useHomeData } from "../home-data"
import { useRoute } from "@/lib/nav"
import { useLeft } from "../common/parts"
import { Section } from "./parts"
import { SkelStage, Stage } from "./stage"

/** Rails painted on the first frame; the rest follow in a transition right after. TV paints fewer first: it is the slowest to lay out. */
const FIRST_RAILS = isTv ? 2 : 4

type Flags = ReturnType<typeof useCardFlags>
/** One rail under a numbered section header. The opener is stable per rail, so memoised Cards skip re-rendering. */
function CardRail({ n, title, onSeeAll, items, variant, pct, sub, open, flags }: { n: number; title: string; onSeeAll?: () => void; items: Item[]; variant: "wide" | "poster"; pct?: (i: Item) => number | undefined; sub: (i: Item) => string | undefined; open: (i: Item, from?: Item[]) => void; flags: Flags }) {
  const onOpen = useCallback((i: Item) => open(i, items), [open, items])
  return (
    <Section n={n} title={title} count={items.length} onSeeAll={onSeeAll}>
      {items.map((i) => <Card key={i.id} item={i} variant={variant} pct={pct?.(i)} sub={sub(i)} onOpen={onOpen} fav={flags.fav(i)} locked={flags.locked(i)} badge={flags.badge} />)}
    </Section>
  )
}

/** Nothing watched or saved yet and no picks: point at the three places to start. */
function Welcome() {
  const t = useT()
  const go = useRoute((s) => s.reset)
  return (
    <div className="cl-welcome m-rise">
      <span className="cl-kicker">{t("gtv.home.forYou")}</span>
      <h2 className="cl-display text-5xl">{t("gtv.home.welcome")}</h2>
      <p className="max-w-lg text-base text-muted-foreground">{t("gtv.home.empty")}</p>
      <div data-nav-group className="flex flex-wrap gap-2">
        <Pill variant="primary" data-autofocus onClick={() => go("live")}><Tv />{t("nav.live")}</Pill>
        <Pill onClick={() => go("movies")}><Film />{t("nav.movies")}</Pill>
        <Pill onClick={() => go("series")}><Clapperboard />{t("nav.shows")}</Pill>
      </div>
    </div>
  )
}

/** Classic Home: the split hero, then every rail under a numbered section header with a hairline rule and a See all link. */
export default function Home() {
  const t = useT()
  const h = useHomeData()
  const left = useLeft()
  const flags = useCardFlags()
  const ready = h.status === "ready"
  const [allRails, setAllRails] = useState(false)
  useEffect(() => {
    if (!ready || allRails) return
    const id = requestAnimationFrame(() => startTransition(() => setAllRails(true)))
    return () => cancelAnimationFrame(id)
  }, [ready, allRails])
  const rails = allRails ? h.rails : h.rails.slice(0, FIRST_RAILS)
  const empty = !h.featured.length && !h.rails.some((r) => r.items.length)

  return (
    <Shell page="home" title={h.sourceName ?? t("gtv.home.forYou")}>
      {h.status === "loading" && (
        <div role="status" aria-label={h.msg} className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-hidden ps-[var(--gs)] pe-[var(--gx)]">
          <SkelStage />
          <SkelRail variant="wide" n={6} />
          <div className="sr-only">{h.msg}</div>
        </div>
      )}
      {h.status === "error" && (
        <Empty><div className="flex flex-col items-center gap-4"><div className="text-destructive">{h.msg}</div>
          <div className="flex gap-3"><TvButton onClick={h.retry}>{t("gtv.home.retry")}</TvButton><TvButton variant="secondary" onClick={h.changeSource}>{t("gtv.home.changeSource")}</TvButton></div></div></Empty>
      )}
      {ready && (
        <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
          {empty ? <Welcome /> : <Stage picks={h.featured} watch={h.watch} info={h.info} isFav={h.isFav} toggleFav={h.toggleFav} />}
          {rails.map((r, i) => (
            <CardRail key={r.key} n={i + 1} title={r.title} onSeeAll={r.seeAll} items={r.items} variant={r.card ?? r.kind} pct={r.pct} sub={r.pct ? left : (x) => r.sub?.(x)} open={h.open} flags={flags} />
          ))}
        </div>
      )}
    </Shell>
  )
}
