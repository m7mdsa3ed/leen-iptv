import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Credit } from "@/lib/meta/types"
import { TitleRow } from "../ui"

const age = (b: string, d?: string) => {
  const end = d ? new Date(d) : new Date(), s = new Date(b)
  let a = end.getFullYear() - s.getFullYear()
  if (end.getMonth() < s.getMonth() || (end.getMonth() === s.getMonth() && end.getDate() < s.getDate())) a--
  return a
}
const fdate = (d: string) => fmt.date(new Date(d), { year: "numeric", month: "long", day: "numeric" })

/** Lite cast / crew page: small photo, name, facts, bio; then In your library as rows and the filmography as a plain year / title / role table (rows in the library open). */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const { name: title, info, loading, error, available, library, filmography, match, openCredit, open, openSettings, back } = usePersonPage(id, name)
  const t = useT()
  const [more, setMore] = useState(false)
  const facts = info ? [info.birthday && (info.deathday ? t("pages.person.born", { date: fdate(info.birthday) }) : t("pages.person.bornAge", { date: fdate(info.birthday), age: age(info.birthday) })), info.deathday && (info.birthday ? t("pages.person.diedAge", { date: fdate(info.deathday), age: age(info.birthday, info.deathday) }) : t("pages.person.died", { date: fdate(info.deathday) })), info.birthplace].filter(Boolean) as string[] : []
  const credit = (c: Credit) => {
    const inLib = !!match(c)
    const body = <><span dir="ltr" className="lt-num">{c.year ? fmt.digits(c.year) : "\u2013"}</span><span className="lt-row-main"><span dir="auto" className="lt-row-title">{c.title}</span><span dir="auto" className="lt-sub">{[c.role, !inLib && t("pages.person.notInLibrary")].filter(Boolean).join("  \u00b7  ")}</span></span></>
    return <li key={`${c.id}:${c.role ?? ""}`}>{inLib ? <button type="button" data-nav data-pill onClick={() => openCredit(c)} className="lt-row">{body}</button> : <div className="lt-row lt-row-off">{body}</div>}</li>
  }
  return (
    <Shell page="" title={title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-8">
        <header className="lt-info">
          {info?.photo ? <img src={info.photo} alt="" decoding="async" loading="lazy" className="lt-poster" /> : <div aria-hidden className="lt-poster lt-initial">{title.slice(0, 1)}</div>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              {!isTv && <button type="button" data-nav data-pill onClick={back} aria-label={t("common.back")} title={t("common.back")} className="lt-icon"><ArrowLeft aria-hidden className="rtl-flip" /></button>}
              <span className="lt-kicker">{info?.department || t("lt.person.kicker")}</span>
            </div>
            <h1 dir="auto" className="lt-h1">{title}</h1>
            {facts.length > 0 && <p className="lt-sub lt-facts">{facts.map((m, i) => <span key={m}>{i > 0 && "  \u00b7  "}<bdi>{m}</bdi></span>)}</p>}
            {info?.aka.length ? <p className="lt-sub mt-1">{t("pages.person.aka", { names: info.aka.join(", ") })}</p> : null}
            {info?.bio && (<>
              <p dir="auto" className={`lt-plot whitespace-pre-line ${more ? "" : "line-clamp-4"}`}>{info.bio}</p>
              {info.bio.length > 300 && <div className="lt-actions"><button type="button" data-nav data-pill data-autofocus="" onClick={() => setMore(!more)} className="lt-btn">{more ? t("pages.person.showLess") : t("pages.person.readMore")}</button></div>}
            </>)}
            {!isTv && info?.imdb && <a className="lt-link mt-2 inline-block" href={`https://www.imdb.com/name/${info.imdb}/`} target="_blank" rel="noreferrer">{t("pages.person.imdb")}</a>}
            {!available && <div className="lt-note"><p>{t("pages.person.needKey")}</p><div className="lt-actions"><button type="button" data-nav data-pill data-primary data-autofocus="" onClick={() => openSettings()} className="lt-btn lt-btn-main">{t("pages.openSettings")}</button></div></div>}
            {available && loading && <p role="status" className="lt-sub mt-3">{t("pages.person.loading")}</p>}
            {available && !loading && !info && <p className="lt-sub mt-3">{error || t("pages.person.noProfile")}</p>}
          </div>
        </header>
        {library.length > 0 && (
          <section className="lt-block" aria-label={t("pages.person.inLibrary")}>
            <h2 className="lt-sec-title">{t("pages.person.inLibrary")}</h2>
            <ul data-nav-group className="lt-list lt-cols">{library.map(({ item, credit: c }) => <li key={item.id}><TitleRow item={item} sub={c.role} onOpen={() => void open(item)} /></li>)}</ul>
          </section>
        )}
        {filmography.length > 0 && (
          <section className="lt-block" aria-label={t("pages.person.filmography")}>
            <h2 className="lt-sec-title">{t("pages.person.filmography")}</h2>
            <ul data-nav-group className="lt-list">{filmography.map(credit)}</ul>
          </section>
        )}
      </div>
    </Shell>
  )
}
