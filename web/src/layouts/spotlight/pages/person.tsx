import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { Card, Pill, RoundButton, SkelBar, SkelRail, useStaged } from "@/components/gtv"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Credit } from "@/lib/meta/types"
import type { ReactNode } from "react"

const age = (b: string, d?: string) => {
  const end = d ? new Date(d) : new Date(), s = new Date(b)
  let a = end.getFullYear() - s.getFullYear()
  if (end.getMonth() < s.getMonth() || (end.getMonth() === s.getMonth() && end.getDate() < s.getDate())) a--
  return a
}
const fdate = (d: string) => fmt.date(new Date(d), { year: "numeric", month: "long", day: "numeric" })

function Row({ title, children }: { title: string; children: ReactNode }) {
  const staged = useStaged(children)
  return (
    <section className="sp-row -ms-[var(--gs)] -me-[var(--gx)]">
      <div className="ps-[var(--gs)] pe-[var(--gx)]"><h2 className="sp-row-head">{title}</h2></div>
      <div data-nav-group className="rail rail-in !mx-0">{staged}</div>
    </section>
  )
}

/** Spotlight cast / crew profile: a round portrait with the name in display type and fact chips, the bio, then In your library / Known for / Filmography rows. */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const { name: title, info, loading, error, available, library, known, filmography: all, pseudo, match, openCredit, open, openSettings, back } = usePersonPage(id, name)
  const t = useT()
  const [more, setMore] = useState(false)
  const sub = (c: Credit) => [c.year && fmt.digits(c.year), c.role].filter(Boolean).join(" · ") + (match(c) ? "" : ` · ${t("pages.person.notInLibrary")}`)
  const credit = (c: Credit) => <Card key={c.id} item={pseudo(c)} sub={sub(c)} onOpen={() => openCredit(c)} />
  const facts = info ? [info.department, info.birthday && (info.deathday ? t("pages.person.born", { date: fdate(info.birthday) }) : t("pages.person.bornAge", { date: fdate(info.birthday), age: age(info.birthday) })), info.deathday && (info.birthday ? t("pages.person.diedAge", { date: fdate(info.deathday), age: age(info.birthday, info.deathday) }) : t("pages.person.died", { date: fdate(info.deathday) })), info.birthplace].filter(Boolean) as string[] : []
  return (
    <Shell page="" title={title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {!isTv && <RoundButton label={t("common.back")} onClick={back} className="sp-round mb-4"><ArrowLeft className="rtl-flip" /></RoundButton>}
        <header className="sp-person m-rise">
          {info?.photo ? <img src={info.photo} alt="" decoding="async" className="sp-person-photo" /> : <div className="sp-person-photo grid place-items-center text-5xl font-bold">{title.slice(0, 1)}</div>}
          <div className="min-w-0 flex-1">
            <span className="sp-eyebrow">{info?.department || t("sp.person.kicker")}</span>
            <h1 dir="auto" className="sp-title">{title}</h1>
            {facts.length > 1 && <div className="sp-facts">{facts.slice(info?.department ? 1 : 0).map((m) => <span key={m} className="sp-fact"><bdi>{m}</bdi></span>)}</div>}
            {info?.aka.length ? <p className="mt-3 text-sm text-muted-foreground">{t("pages.person.aka", { names: info.aka.join(", ") })}</p> : null}
            {info?.bio && (<>
              <p dir="auto" className={`mt-4 max-w-3xl whitespace-pre-line text-base leading-relaxed text-foreground/85 ${more ? "" : "line-clamp-4"}`}>{info.bio}</p>
              {info.bio.length > 300 && <div className="-ms-1 mt-2 p-1"><Pill data-autofocus="" onClick={() => setMore(!more)}>{more ? t("pages.person.showLess") : t("pages.person.readMore")}</Pill></div>}
            </>)}
            {!isTv && info?.imdb && <a className="sp-link mt-3 inline-block text-sm" href={`https://www.imdb.com/name/${info.imdb}/`} target="_blank" rel="noreferrer">{t("pages.person.imdb")}</a>}
            {!available && (
              <div className="sp-note mt-5"><p>{t("pages.person.needKey")}</p><div className="-ms-1 mt-3 p-1"><Pill variant="primary" data-autofocus="" onClick={() => openSettings()}>{t("pages.openSettings")}</Pill></div></div>
            )}
            {available && loading && <div role="status" aria-label={t("pages.person.loading")} className="mt-5 max-w-3xl space-y-3"><SkelBar className="w-full" /><SkelBar className="w-11/12" /><SkelBar className="w-3/4" /></div>}
            {available && !loading && !info && <p className="mt-4 text-muted-foreground">{error || t("pages.person.noProfile")}</p>}
          </div>
        </header>
        {available && loading && <div className="mt-8"><SkelRail /></div>}
        {library.length > 0 && <Row title={t("pages.person.inLibrary")}>{library.map(({ item, credit: c }) => <Card key={item.id} item={item} sub={c.role} onOpen={() => void open(item)} />)}</Row>}
        {known.length > 0 && <Row title={t("pages.person.known")}>{known.map(credit)}</Row>}
        {all.length > 0 && <Row title={t("pages.person.filmography")}>{all.map(credit)}</Row>}
      </div>
    </Shell>
  )
}
