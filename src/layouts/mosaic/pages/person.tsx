import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { Card, Pill, RoundButton, SkelBar } from "@/components/gtv"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Credit } from "@/lib/meta/types"
import { Section } from "../ui"

const age = (b: string, d?: string) => {
  const end = d ? new Date(d) : new Date(), s = new Date(b)
  let a = end.getFullYear() - s.getFullYear()
  if (end.getMonth() < s.getMonth() || (end.getMonth() === s.getMonth() && end.getDate() < s.getDate())) a--
  return a
}
const fdate = (d: string) => fmt.date(new Date(d), { year: "numeric", month: "long", day: "numeric" })

/** Mosaic cast / crew profile: the same two columns as Details (portrait + facts column, bio + numbered sections of poster cells). */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const { name: title, info, loading, error, available, library, known, filmography: all, pseudo, match, openCredit, open, openSettings, back } = usePersonPage(id, name)
  const t = useT()
  const [more, setMore] = useState(false)
  const sub = (c: Credit) => [c.year && fmt.digits(c.year), c.role].filter(Boolean).join(" · ") + (match(c) ? "" : ` · ${t("pages.person.notInLibrary")}`)
  const credit = (c: Credit) => <Card key={c.id} item={pseudo(c)} fluid sub={sub(c)} onOpen={() => openCredit(c)} />
  const facts = info ? [info.birthday && (info.deathday ? t("pages.person.born", { date: fdate(info.birthday) }) : t("pages.person.bornAge", { date: fdate(info.birthday), age: age(info.birthday) })), info.deathday && (info.birthday ? t("pages.person.diedAge", { date: fdate(info.deathday), age: age(info.birthday, info.deathday) }) : t("pages.person.died", { date: fdate(info.deathday) })), info.birthplace].filter(Boolean) as string[] : []
  let n = 0
  return (
    <Shell page="" title={title} sub>
      <div className="mo-detail under-top under-bottom">
        <aside className="mo-dcol">
          {!isTv && <RoundButton label={t("common.back")} onClick={back} className="mo-sq mo-back"><ArrowLeft className="rtl-flip" /></RoundButton>}
          <div className="mo-dposter m-pop">
            {info?.photo ? <img src={info.photo} alt="" decoding="async" className="aspect-[2/3] w-full object-cover" /> : <div className="mo-initial">{title.slice(0, 1)}</div>}
          </div>
          <span className="mo-label">{info?.department || t("mo.person.kicker")}</span>
          {facts.length > 0 && <ul className="mo-facts mo-facts-col">{facts.map((m) => <li key={m}><bdi>{m}</bdi></li>)}</ul>}
          {info?.aka.length ? <p className="mo-muted text-sm">{t("pages.person.aka", { names: info.aka.join(", ") })}</p> : null}
          {!isTv && info?.imdb && <a className="mo-link text-sm" href={`https://www.imdb.com/name/${info.imdb}/`} target="_blank" rel="noreferrer">{t("pages.person.imdb")}</a>}
        </aside>
        <div className="mo-dmain">
          <h1 dir="auto" className="mo-dtitle m-rise">{title}</h1>
          {info?.bio && (<>
            <p dir="auto" className={`mo-dplot whitespace-pre-line ${more ? "" : "line-clamp-5"}`}>{info.bio}</p>
            {info.bio.length > 300 && <div className="mt-2"><Pill data-autofocus="" onClick={() => setMore(!more)} className="mo-btn">{more ? t("pages.person.showLess") : t("pages.person.readMore")}</Pill></div>}
          </>)}
          {!available && (
            <div className="mo-note"><p>{t("pages.person.needKey")}</p><Pill variant="primary" data-autofocus="" onClick={() => openSettings()} className="mo-btn mt-3">{t("pages.openSettings")}</Pill></div>
          )}
          {available && loading && <div role="status" aria-label={t("pages.person.loading")} className="mt-5 max-w-3xl space-y-3"><SkelBar className="w-full" /><SkelBar className="w-11/12" /><SkelBar className="w-3/4" /></div>}
          {available && !loading && !info && <p className="mo-muted mt-4">{error || t("pages.person.noProfile")}</p>}
          {library.length > 0 && <Section n={++n} title={t("pages.person.inLibrary")} count={fmt.plural("mo.count.titles", library.length)}><div data-nav-group className="mo-cells">{library.map(({ item, credit: c }) => <Card key={item.id} item={item} fluid sub={c.role} onOpen={() => void open(item)} />)}</div></Section>}
          {known.length > 0 && <Section n={++n} title={t("pages.person.known")}><div data-nav-group className="mo-cells">{known.map(credit)}</div></Section>}
          {all.length > 0 && <Section n={++n} title={t("pages.person.filmography")} count={fmt.plural("mo.count.titles", all.length)}><div data-nav-group className="mo-cells">{all.map(credit)}</div></Section>}
        </div>
      </div>
    </Shell>
  )
}
