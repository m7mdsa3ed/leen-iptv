import { useCallback, useMemo } from "react"
import { Heart, Play, Sparkles } from "lucide-react"
import { Art, Pill, RoundButton, SkelRail } from "@/components/gtv"
import { Pending, Shell } from "@/components/tv/ui"
import { useProfile } from "@/lib/store"
import { useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { useHomeData, type HomeRail } from "../home-data"
import { useLeft } from "../common/parts"
import { Note, Row, Tile, TONES, useKidFilter } from "./parts"
import { kidScore } from "./safe"

/**
 * Kids Home (kids.css "Home"): a hello with the child's name, ONE big pick of the day (poster, title, a big Play and a heart),
 * then rows of big tiles: keep watching, my favourites, my channels, new, and the category rows with kid-sounding categories first.
 * Every row only lists what this profile may open (no locked category, no adult words); an emptied row is dropped.
 */
export default function Home() {
  const t = useT()
  const p = useProfile()
  const H = useHomeData()
  const kid = useKidFilter()
  const left = useLeft()
  const rails = useMemo(() => H.rails
    .map((r) => ({ ...r, items: r.items.filter(kid.show) }))
    .filter((r) => r.items.length)
    .map((r, i) => [r, i] as const)
    .sort((a, b) => kidScore(b[0].title) - kidScore(a[0].title) || a[1] - b[1]) // personal rows keep their place (their titles are not kiddy), category rows: kid ones first
    .map(([r]) => r), [H.rails, kid])
  const pick = useMemo(() => H.featured.map((f) => f.item).find((i) => i.kind !== "live" && kid.show(i)) ?? rails.find((r) => r.key !== "live")?.items[0], [H.featured, rails, kid])

  return (
    <Shell page="home" title={t("kd.tab.home")}>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-10">
        <div className="kd-hello m-rise">
          <span aria-hidden className="kd-sun" />
          <h1 dir="auto" className="kd-title">{p ? t("kd.home.hello", { name: p.name }) : t("kd.home.helloAnon")}</h1>
          <p className="kd-line">{t("kd.home.line")}</p>
        </div>
        {H.status !== "ready" && !rails.length ? (
          H.status === "error" ? <Pending /> : <div className="pt-2"><SkelRail /><SkelRail /></div>
        ) : !rails.length ? (
          <Note icon={<Sparkles />} title={t("kd.home.emptyTitle")} text={t("kd.home.emptyText")} />
        ) : (
          <>
            {pick && <Pick item={pick} onPlay={H.watch} onInfo={H.info} fav={H.isFav(pick)} onFav={H.toggleFav} />}
            {rails.map((r, i) => <KidRow key={r.key} r={r} tone={TONES[(i + 1) % TONES.length]} open={H.open} left={left} />)}
          </>
        )}
      </div>
    </Shell>
  )
}

function KidRow({ r, tone, open, left }: { r: HomeRail; tone: (typeof TONES)[number]; open: (i: Item, from?: Item[]) => void; left: (i: Item) => string | undefined }) {
  const t = useT()
  const onOpen = useCallback((i: Item) => open(i, r.items), [open, r.items])
  const title = r.key === "cont" ? t("kd.home.keepWatching") : r.key === "favs" ? t("kd.home.favs") : r.key === "live" ? t("kd.home.channels") : r.key === "added" ? t("kd.home.new") : r.title
  const wide = r.key === "live" || r.key === "cont"
  return (
    <Row title={title} tone={tone}>
      {r.items.map((i) => <Tile key={i.id} item={i} wide={wide || i.kind === "live"} pct={r.pct?.(i)} sub={r.pct ? left(i) : undefined} onOpen={onOpen} />)}
    </Row>
  )
}

/** The pick of the day: a tilted poster on a sunny card, the title, one big Play and a heart. */
function Pick({ item, onPlay, onInfo, fav, onFav }: { item: Item; onPlay: (i: Item) => void; onInfo: (i: Item) => void; fav: boolean; onFav: (i: Item) => void }) {
  const t = useT()
  return (
    <section aria-label={t("kd.home.pick")} className="kd-pick m-rise">
      <div aria-hidden onClick={() => onInfo(item)} className="kd-pick-art">
        <span className="kd-frame"><Art item={item} className="rounded-[inherit]" /></span>
      </div>
      <div className="min-w-0 flex-1">
        <span className="kd-badge"><Sparkles aria-hidden className="size-4" />{t("kd.home.pick")}</span>
        <h2 dir="auto" className="kd-pick-title">{item.name}</h2>
        <div data-nav-group className="kd-actions">
          <Pill variant="primary" data-autofocus="" onClick={() => onPlay(item)} className="kd-play"><Play className="fill-current" />{item.kind === "series" ? t("kd.home.watch") : t("kd.play")}</Pill>
          <RoundButton label={t(fav ? "kd.unfav" : "kd.fav")} aria-pressed={fav} onClick={() => onFav(item)} className="kd-heart"><Heart className={fav ? "fill-current" : undefined} /></RoundButton>
        </div>
      </div>
    </section>
  )
}
