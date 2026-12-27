import { useState } from "react"
import { Pause } from "lucide-react"
import { Art, SkelBar } from "@/components/gtv"
import { useDetail } from "@/layouts/hooks/use-detail"
import { useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { LiveHead } from "./live"
import { useSeriesOf } from "./panel"
import { useStats } from "./stats"
import { Tag } from "./ui"
import type { P } from "./use-player"
import { describe } from "./util"

/* What a pause puts over the picture: the title's metadata instead of the bare dock head, standing on the scrubber (player.css
   .pl-paused). Nothing in it is focusable: the controls below keep the D-pad. */

export function PausedInfo({ p }: { p: P }) {
  return p.live ? <div className="pl-paused" data-live><LiveHead item={p.item} full /></div> : <VodPaused p={p} />
}

/** Movie / episode: the poster, and beside it the title, facts, ratings and the picture and sound in a word each, genres, the plot,
 *  who made it and what follows. */
function VodPaused({ p }: { p: P }) {
  const t = useT()
  const series = useSeriesOf(p.item)
  const D = useDetail(p.episode ? series?.id ?? "" : p.item.id)
  const stats = useStats(p.E.statsRef)
  const { title: srcTitle, sub } = describe(p.item, t)
  const title = D.meta?.title || srcTitle // the metadata title, not the panel's raw (often mangled) series name
  const [badLogo, setBadLogo] = useState<string>()
  const logo = D.logo && D.logo !== badLogo ? D.logo : undefined
  const plot = (p.episode && p.item.plot) || D.plot || p.item.plot
  const picture = stats?.height ? (stats.height >= 2000 ? "4K" : `${stats.height}p`) : ""
  const facts = [...D.chips, ...D.ratings.map((r) => `${D.ratingName(r.source)} ${r.value}`), picture, stats?.audio ?? ""].filter(Boolean)
  const made = ([
    [t("player.more.director"), D.directors.slice(0, 4).join(", ")],
    [t("player.more.cast"), D.cast.slice(0, 4).map((c) => c.name).join(", ")],
    [t("player.next"), p.episode && p.nextItem ? describe(p.nextItem, t).sub : ""],
  ]).filter(([, v]) => v)
  return (
    <div className="pl-paused">
      {(D.poster ?? p.item.logo) && <Poster item={D.poster ?? p.item} />}
      <div className="pl-paused-body">
        <div className="pl-paused-eyebrow"><Pause />{t("player.paused")}</div>
        {logo
          ? <img src={logo} alt={title} onError={() => setBadLogo(logo)} className="max-h-[min(6rem,14vh)] max-w-[min(100%,24rem)] self-start object-contain object-left rtl:object-right" />
          : <div dir="auto" data-big className="pl-title">{title}</div>}
        {sub && <div dir="auto" className="pl-sub pl-trunc font-medium">{sub}</div>}
        {facts.length > 0 && <div className="pl-wrap py-1">{facts.map((f) => <Tag key={f}>{f}</Tag>)}</div>}
        {D.genres.length > 0 && <div dir="auto" className="pl-meta pl-trunc font-medium">{D.genres.slice(0, 4).join("  ·  ")}</div>}
        {plot ? <p dir="auto" className="pl-text pl-paused-plot">{plot}</p> : D.loading ? <div className="space-y-2 pt-1"><SkelBar className="w-full" /><SkelBar className="w-2/3" /></div> : null}
        {made.length > 0 && <dl className="pl-made pt-1">{made.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>}
      </div>
    </div>
  )
}

/** The metadata poster when there is one, else the source logo (the Art frame draws a name tile without either). */
function Poster({ item }: { item: Item }) {
  return (
    <div className="pl-paused-art">
      <Art item={item} variant="poster" w={224} className="w-full" />
    </div>
  )
}
