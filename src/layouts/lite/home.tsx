import { ChevronRight } from "lucide-react"
import { Empty, Shell } from "@/components/tv/ui"
import { useLeft } from "../common/parts"
import { useHomeData } from "../home-data"
import { useMode } from "@/lib/device"
import { useRoute } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import type { Item } from "@/lib/types"
import { facts, Loading, TitleRow } from "./ui"

const OWN = ["cont", "favs", "live", "added"]

/**
 * Lite Home: short text lists, no hero, no artwork beyond row thumbnails. Continue watching, Watchlist, Recent channels and Recently added
 * (in the user's Home row order, hidden rows skipped) as compact rows, laid out in as many columns as fit; then "Browse" = the category rows
 * folded into plain links to their pages.
 */
export default function Home() {
  const t = useT()
  const tv = useMode() === "tv"
  const reset = useRoute((s) => s.reset)
  const { status, rails, open } = useHomeData()
  const left = useLeft()
  const n = tv ? 6 : 8
  const own = rails.filter((r) => OWN.includes(r.key))
  const more = rails.filter((r) => r.seeAll && !OWN.includes(r.key))
  const sub = (key: string, i: Item) =>
    key === "cont" ? [facts(i), left(i)].filter(Boolean).join("  \u00b7  ")
      : i.kind === "live" ? [i.num != null && t("lt.live.num", { n: fmt.digits(i.num) }), i.group].filter(Boolean).join("  \u00b7  ")
        : undefined

  return (
    <Shell page="home" title={t("lt.tab.home")}>
      {!own.length && !more.length ? (
        status !== "ready" ? <Loading /> : (
          <Empty>
            <div className="flex max-w-xl flex-col items-center gap-4 px-6 text-center">
              <p>{t("lt.home.empty")}</p>
              <div data-nav-group className="flex flex-wrap justify-center gap-2">
                <button type="button" data-nav data-pill data-primary data-autofocus="" onClick={() => reset("movies")} className="lt-btn lt-btn-main">{t("lt.tab.movies")}</button>
                <button type="button" data-nav data-pill onClick={() => reset("live")} className="lt-btn">{t("lt.tab.live")}</button>
              </div>
            </div>
          </Empty>
        )
      ) : (
        <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
          <div className="lt-home">
            {own.map((r) => (
              <section key={r.key} aria-label={r.title} className="lt-sec">
                <div className="lt-sec-head">
                  <h2 className="lt-sec-title">{r.title}</h2>
                  <span className="lt-count">{fmt.number(r.items.length)}</span>
                  {r.seeAll && <button type="button" data-nav data-pill onClick={r.seeAll} className="lt-more">{t("gtv.home.seeAll")}</button>}
                </div>
                <ul data-nav-group className="lt-list">
                  {r.items.slice(0, n).map((i) => <li key={i.id}><TitleRow item={i} onOpen={(x) => open(x, r.items)} sub={sub(r.key, i)} pct={r.pct?.(i)} /></li>)}
                </ul>
              </section>
            ))}
            {more.length > 0 && (
              <section aria-label={t("lt.home.browse")} className="lt-sec">
                <div className="lt-sec-head"><h2 className="lt-sec-title">{t("lt.home.browse")}</h2></div>
                <ul className="lt-list">
                  {more.map((r) => (
                    <li key={r.key}>
                      <button type="button" data-nav data-pill onClick={r.seeAll} className="lt-row lt-link-row">
                        <span dir="auto" className="lt-row-title flex-1">{r.title}</span>
                        <ChevronRight aria-hidden className="lt-flag rtl-flip" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </Shell>
  )
}
