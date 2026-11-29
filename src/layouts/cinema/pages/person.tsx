import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { Card, Pill, RoundButton, SkelBar, SkelRail } from "@/components/gtv"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Credit } from "@/lib/meta/types"
import { Reel } from "../home"

const age = (b: string, d?: string) => {
  const end = d ? new Date(d) : new Date(), s = new Date(b)
  let a = end.getFullYear() - s.getFullYear()
  if (end.getMonth() < s.getMonth() || (end.getMonth() === s.getMonth() && end.getDate() < s.getDate())) a--
  return a
}
const fdate = (d: string) => fmt.date(new Date(d), { year: "numeric", month: "long", day: "numeric" })

/** Cinema cast / crew profile: a portrait print beside the name in serif, facts in spaced caps, the bio, then numbered reels: In your library / Known for / Filmography. */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const { name: title, info, loading, error, available, library, known, filmography: all, pseudo, match, openCredit, open, openSettings, back } = usePersonPage(id, name)
  const t = useT()
  const [more, setMore] = useState(false)
  const sub = (c: Credit) => [c.year && fmt.digits(c.year), c.role].filter(Boolean).join(" · ") + (match(c) ? "" : ` · ${t("pages.person.notInLibrary")}`)
  const credit = (c: Credit) => <Card key={c.id} item={pseudo(c)} sub={sub(c)} onOpen={() => openCredit(c)} />
  const facts = info ? [info.birthday && (info.deathday ? t("pages.person.born", { date: fdate(info.birthday) }) : t("pages.person.bornAge", { date: fdate(info.birthday), age: age(info.birthday) })), info.deathday && (info.birthday ? t("pages.person.diedAge", { date: fdate(info.deathday), age: age(info.birthday, info.deathday) }) : t("pages.person.died", { date: fdate(info.deathday) })), info.birthplace].filter(Boolean) as string[] : []
  let n = 0
  return (
    <Shell page="" title={title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {!isTv && <RoundButton label={t("common.back")} onClick={back} className="cn-icon-btn mb-4"><ArrowLeft className="rtl-flip" /></RoundButton>}
        <header className="cn-person m-rise">
          {info?.photo ? <img src={info.photo} alt="" decoding="async" className="cn-person-photo" /> : <div aria-hidden className="cn-person-photo cn-person-initial">{title.slice(0, 1)}</div>}
          <div className="min-w-0 flex-1">
            <span className="cn-kicker">{info?.department || t("cn.person.kicker")}</span>
            <h1 dir="auto" className="cn-page-title cn-page-title-show mt-2">{title}</h1>
            {facts.length > 0 && <div className="cn-facts">{facts.map((m) => <span key={m}><bdi>{m}</bdi></span>)}</div>}
            {info?.aka.length ? <p className="cn-meta mt-3">{t("pages.person.aka", { names: info.aka.join(", ") })}</p> : null}
            {info?.bio && (<>
              <p dir="auto" className={`cn-bio ${more ? "" : "line-clamp-4"}`}>{info.bio}</p>
              {info.bio.length > 300 && <div className="-ms-1 mt-2 p-1"><Pill data-autofocus="" onClick={() => setMore(!more)} className="cn-cta cn-cta-ghost">{more ? t("pages.person.showLess") : t("pages.person.readMore")}</Pill></div>}
            </>)}
            {!isTv && info?.imdb && <a className="cn-link -ms-2 mt-3 inline-flex text-sm" href={`https://www.imdb.com/name/${info.imdb}/`} target="_blank" rel="noreferrer">{t("pages.person.imdb")}</a>}
            {!available && (
              <div className="cn-note mt-5"><p>{t("pages.person.needKey")}</p><div className="-ms-1 mt-3 p-1"><Pill variant="primary" data-autofocus="" onClick={() => openSettings()} className="cn-cta">{t("pages.openSettings")}</Pill></div></div>
            )}
            {available && loading && <div role="status" aria-label={t("pages.person.loading")} className="mt-5 max-w-3xl space-y-3"><SkelBar className="w-full" /><SkelBar className="w-11/12" /><SkelBar className="w-3/4" /></div>}
            {available && !loading && !info && <p className="mt-4 text-muted-foreground">{error || t("pages.person.noProfile")}</p>}
          </div>
        </header>
        {available && loading && <div className="mt-8"><SkelRail /></div>}
        {library.length > 0 && <Reel n={++n} title={t("pages.person.inLibrary")}>{library.map(({ item, credit: c }) => <Card key={item.id} item={item} sub={c.role} onOpen={() => void open(item)} />)}</Reel>}
        {known.length > 0 && <Reel n={++n} title={t("pages.person.known")}>{known.map(credit)}</Reel>}
        {all.length > 0 && <Reel n={++n} title={t("pages.person.filmography")}>{all.map(credit)}</Reel>}
      </div>
    </Shell>
  )
}
