import { useState, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { Card, Pill, RoundButton, SkelBar, SkelRail, useStaged } from "@/components/gtv"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { isTv } from "@/lib/device"
import { fmt, useT } from "@/lib/i18n"
import type { Credit } from "@/lib/meta/types"

const age = (b: string, d?: string) => {
  const end = d ? new Date(d) : new Date(), s = new Date(b)
  let a = end.getFullYear() - s.getFullYear()
  if (end.getMonth() < s.getMonth() || (end.getMonth() === s.getMonth() && end.getDate() < s.getDate())) a--
  return a
}
const fdate = (d: string) => fmt.date(new Date(d), { year: "numeric", month: "long", day: "numeric" })

function Row({ title, n, children }: { title: string; n: number; children: ReactNode }) {
  const staged = useStaged(children)
  return (
    <section className="rl-row -ms-[var(--gs)] -me-[var(--gx)]">
      <div className="ps-[var(--gs)] pe-[var(--gx)]"><h2 className="rl-row-head"><span aria-hidden dir="ltr" className="rl-tab-n">{fmt.digits(String(n).padStart(2, "0"))}</span>{title}</h2></div>
      <div data-nav-group className="rail rail-in !mx-0">{staged}</div>
    </section>
  )
}

/** Reel cast / crew profile: a title card (portrait in a frame, name in display type, facts, bio), then numbered strips of In your library /
    Known for / Filmography. */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const { name: title, info, loading, error, available, library, known, filmography: all, pseudo, match, openCredit, open, openSettings, back } = usePersonPage(id, name)
  const t = useT()
  const [more, setMore] = useState(false)
  const sub = (c: Credit) => [c.year && fmt.digits(c.year), c.role].filter(Boolean).join(" · ") + (match(c) ? "" : ` · ${t("pages.person.notInLibrary")}`)
  const credit = (c: Credit) => <Card key={c.id} item={pseudo(c)} sub={sub(c)} onOpen={() => openCredit(c)} />
  const facts = info ? [info.birthday && (info.deathday ? t("pages.person.born", { date: fdate(info.birthday) }) : t("pages.person.bornAge", { date: fdate(info.birthday), age: age(info.birthday) })), info.deathday && (info.birthday ? t("pages.person.diedAge", { date: fdate(info.deathday), age: age(info.birthday, info.deathday) }) : t("pages.person.died", { date: fdate(info.deathday) })), info.birthplace].filter(Boolean) as string[] : []
  const rows = [library.length > 0, known.length > 0, all.length > 0]
  const num = (k: number) => rows.slice(0, k + 1).filter(Boolean).length
  return (
    <Shell page="" title={title} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">
        {!isTv && <RoundButton label={t("common.back")} onClick={back} className="rl-round mb-4"><ArrowLeft className="rtl-flip" /></RoundButton>}
        <header className="rl-person m-rise">
          <div className="rl-person-frame">{info?.photo ? <img src={info.photo} alt="" decoding="async" className="size-full object-cover" /> : <span className="rl-person-ini">{title.slice(0, 1)}</span>}</div>
          <div className="min-w-0 flex-1">
            <span className="rl-label">{info?.department || t("rl.person.kicker")}</span>
            <h1 dir="auto" className="rl-title">{title}</h1>
            {facts.length > 0 && <div className="rl-facts">{facts.map((m) => <span key={m} className="rl-fact"><bdi>{m}</bdi></span>)}</div>}
            {info?.aka.length ? <p className="mt-3 text-sm text-muted-foreground">{t("pages.person.aka", { names: info.aka.join(", ") })}</p> : null}
            {info?.bio && (<>
              <p dir="auto" className={`mt-4 max-w-3xl whitespace-pre-line text-base leading-relaxed text-foreground/85 ${more ? "" : "line-clamp-4"}`}>{info.bio}</p>
              {info.bio.length > 300 && <div className="-ms-1 mt-2 p-1"><Pill data-autofocus="" onClick={() => setMore(!more)} className="rl-ghost">{more ? t("pages.person.showLess") : t("pages.person.readMore")}</Pill></div>}
            </>)}
            {!isTv && info?.imdb && <a className="rl-link mt-3 inline-block text-sm" href={`https://www.imdb.com/name/${info.imdb}/`} target="_blank" rel="noreferrer">{t("pages.person.imdb")}</a>}
            {!available && (
              <div className="rl-note mt-5"><p>{t("pages.person.needKey")}</p><div className="-ms-1 mt-3 p-1"><Pill variant="primary" data-autofocus="" onClick={() => openSettings()} className="rl-play">{t("pages.openSettings")}</Pill></div></div>
            )}
            {available && loading && <div role="status" aria-label={t("pages.person.loading")} className="mt-5 max-w-3xl space-y-3"><SkelBar className="w-full" /><SkelBar className="w-11/12" /><SkelBar className="w-3/4" /></div>}
            {available && !loading && !info && <p className="mt-4 text-muted-foreground">{error || t("pages.person.noProfile")}</p>}
          </div>
        </header>
        {available && loading && <div className="mt-8"><SkelRail /></div>}
        {library.length > 0 && <Row n={num(0)} title={t("pages.person.inLibrary")}>{library.map(({ item, credit: c }) => <Card key={item.id} item={item} sub={c.role} onOpen={() => void open(item)} />)}</Row>}
        {known.length > 0 && <Row n={num(1)} title={t("pages.person.known")}>{known.map(credit)}</Row>}
        {all.length > 0 && <Row n={num(2)} title={t("pages.person.filmography")}>{all.map(credit)}</Row>}
      </div>
    </Shell>
  )
}
