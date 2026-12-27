import type { ReactNode } from "react"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { RoundButton, useStaged } from "@/components/gtv"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"

/** Classic section: a header row (two-digit index, condensed title, item count, hairline rule, See all) over one .rail of children. */
export function Section({ n, title, count, onSeeAll, children }: { n?: number; title: ReactNode; count?: number; onSeeAll?: () => void; children: ReactNode }) {
  const t = useT()
  const staged = useStaged(children) // TV: first cards now, the rest a moment later
  return (
    <section className="cl-sec">
      <div className="cl-sec-head">
        {n != null && <span aria-hidden dir="ltr" className="cl-sec-n">{fmt.digits(String(n).padStart(2, "0"))}</span>}
        <h2 dir="auto" className="cl-sec-title">{title}</h2>
        {count != null && count > 0 && <span className="cl-sec-count">{fmt.number(count)}</span>}
        <span aria-hidden className="cl-sec-rule" />
        {onSeeAll && (
          <button data-nav data-pill onClick={onSeeAll} aria-label={typeof title === "string" ? t("common.seeAll", { title }) : undefined} className="cl-sec-all">
            {t("gtv.home.seeAll")}<ArrowRight aria-hidden className="rtl-flip size-4" />
          </button>
        )}
      </div>
      <div data-nav-group className="rail rail-in !mx-0">{staged}</div>
    </section>
  )
}

/** Classic page head (Category, Genre, Browse, Live): Back (not on TV: the remote has one), an uppercase eyebrow, a condensed display title and a subline; `end` = controls at the far side. */
export function PageHead({ eyebrow, title, sub, back, end }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; back?: () => void; end?: ReactNode }) {
  const t = useT()
  return (
    <header className="cl-head m-rise">
      {back && !isTv && <RoundButton label={t("gtv.back")} onClick={back} className="cl-head-back"><ArrowLeft className="rtl-flip" /></RoundButton>}
      <div className="min-w-0 flex-1">
        {eyebrow && <div className="cl-kicker">{eyebrow}</div>}
        <h2 dir="auto" className="cl-head-title">{title}</h2>
        {sub && <div className="cl-head-sub">{sub}</div>}
      </div>
      {end && <div data-nav-group className="cl-head-end">{end}</div>}
    </header>
  )
}
