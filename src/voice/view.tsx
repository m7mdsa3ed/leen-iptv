import { memo } from "react"
import { Info, Play } from "lucide-react"
import { Art, Card, Pill } from "@/components/gtv"
import { Logo } from "@/components/tv/ui"
import { fmt, useT } from "@/lib/i18n"
import { usePData } from "@/lib/store"
import { resumable } from "@/lib/progress-pure"
import type { Meta, PersonInfo } from "@/lib/meta/types"
import { pickEntry } from "./ask"
import type { Block, Entry, OnNow } from "./store"

/* The views an answer is drawn as, over the page and above the conversation (tv/crates/leen/src/voice/view.rs): title cards, channels with
   their guide, one title or person in full, facts, tables, text. The tools draw their results; the model composes its own with `show`. */

const openCard = (i: Entry["item"]) => pickEntry({ item: i }, false)

export const AskView = memo(function AskView({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, n) => <section key={n} className="ask-block m-rise" style={{ animationDelay: `${n * 60}ms` }}>{"heading" in b && b.heading && <h2 dir="auto" className="ask-heading">{b.heading}</h2>}<Body b={b} /></section>)}</>
})

function Body({ b }: { b: Block }) {
  switch (b.type) {
    case "titles": return <div data-nav-group className="ask-cards">{b.list.map((e) => (e.out ? <Outside key={e.item.id} e={e} /> : <Card key={e.item.id} fluid item={e.item} variant={e.item.kind === "live" ? "wide" : "poster"} onOpen={openCard} />))}</div>
    case "live": return <div data-cols={b.list.length > 4 ? 2 : 1} className="ask-channels">{b.list.map((r) => <Channel key={`${r.item.id}${r.now?.start ?? r.next?.start ?? ""}`} r={r} />)}</div>
    case "title": return <Title e={b.entry} m={b.meta} />
    case "person": return <Person p={b.info} />
    case "facts": return <dl data-cols={b.rows.length > 4 ? 2 : 1} className="ask-panel ask-facts">{b.rows.map(([k, v], n) => <div key={n}><dt dir="auto">{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>
    case "table": return (
      <div className="ask-panel overflow-x-auto"><table className="ask-table">
        <thead><tr>{b.columns.map((c, n) => <th key={n} dir="auto" scope="col">{c}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, n) => <tr key={n}>{b.columns.map((_, c) => <td key={c} dir="auto">{r[c] ?? ""}</td>)}</tr>)}</tbody>
      </table></div>
    )
    case "text": return <p dir="auto" className="ask-panel ask-text">{b.body}</p>
  }
}

/** A title the metadata providers know and no source has: shown, not playable. */
function Outside({ e }: { e: Entry }) {
  const t = useT()
  return (
    <div className="min-w-0 opacity-75">
      <Art item={e.item} className="rounded-[var(--sp-r)]" />
      <div className="card-info mt-2 px-1"><div dir="auto" className="truncate text-base">{e.item.name}</div><div className="truncate text-sm text-muted-foreground">{t("ask.view.outside")}</div></div>
    </div>
  )
}

function Channel({ r: { item, now, next } }: { r: OnNow }) {
  const t = useT()
  const pct = now ? Math.max(0, Math.min(1, (Date.now() - now.start) / (now.end - now.start))) : 0
  const after = next && `${fmt.time(next.start)}  ${next.title}`
  return (
    <button type="button" data-nav onClick={() => pickEntry({ item }, true)} className="ask-channel">
      <span className="ask-logo"><Logo item={item} className="size-full object-contain" /></span>
      <span className="min-w-0 flex-1">
        <span dir="auto" className="ask-channel-name">{now?.title ?? item.name}</span>
        <span dir="auto" className="ask-channel-sub">{now ? [item.name, t("ask.view.until", { time: fmt.time(now.end) }), after].filter(Boolean).join("  ·  ") : after ?? t("ask.view.noGuide")}</span>
        {now && <span dir="ltr" className="ask-track"><span style={{ transform: `scaleX(${pct})` }} /></span>}
      </span>
    </button>
  )
}

function Title({ e, m }: { e: Entry; m: Meta }) {
  const t = useT()
  const resume = resumable(usePData().progress[e.item.id])
  const chips = [m.year && fmt.digits(m.year), typeof m.runtime === "number" ? fmt.duration(m.runtime) : m.runtime, m.cert, ...m.ratings.slice(0, 3).map((r) => (r.source === "Rating" ? r.value : `${r.source} ${r.value}`)), ...m.genres.slice(0, 3)].filter(Boolean)
  return (
    <div className="ask-panel ask-title">
      <Art item={{ ...e.item, logo: m.poster ?? e.item.logo }} className="ask-title-art" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h2 dir="auto" className="ask-title-name">{m.title ?? e.item.name}</h2>
        {chips.length > 0 && <div className="flex flex-wrap gap-2">{chips.map((c) => <span key={c} dir="auto" className="ask-chip">{c}</span>)}</div>}
        {m.plot && <p dir="auto" className="line-clamp-4 leading-relaxed">{m.plot}</p>}
        {m.directors.length > 0 && <p dir="auto" className="truncate text-sm text-muted-foreground">{t("player.more.director")}: {m.directors.join(", ")}</p>}
        {m.cast.length > 0 && <p dir="auto" className="truncate text-sm text-muted-foreground">{t("player.more.cast")}: {m.cast.slice(0, 5).map((c) => c.name).join(", ")}</p>}
        {e.out ? <p className="mt-auto pt-2 font-medium text-accent-blue">{t("ask.view.outside")}</p> : (
          <div data-nav-group className="mt-auto flex flex-wrap gap-3 pt-2">
            <Pill variant="primary" onClick={() => pickEntry(e, true)}><Play className="fill-current" />{t(resume ? "hooks.detail.resume" : "common.play")}</Pill>
            {e.item.kind !== "live" && <Pill onClick={() => pickEntry(e, false)}><Info />{t("nav.menu.details")}</Pill>}
          </div>
        )}
      </div>
    </div>
  )
}

function Person({ p }: { p: PersonInfo }) {
  const day = (s: string) => { const d = new Date(`${s}T12:00:00`); return isNaN(+d) ? s : fmt.date(d, { year: "numeric", month: "long", day: "numeric" }) }
  const life = p.birthday && (p.deathday ? `${day(p.birthday)} - ${day(p.deathday)}` : day(p.birthday))
  return (
    <div className="ask-panel ask-title">
      {p.photo && <img src={p.photo} alt="" className="ask-face" />}
      <div className="min-w-0 flex-1 space-y-2">
        <h2 dir="auto" className="ask-title-name">{p.name}</h2>
        <p dir="auto" className="text-sm text-muted-foreground">{[life, p.birthplace].filter(Boolean).join("  ·  ")}</p>
        {p.bio && <p dir="auto" className="line-clamp-4 leading-relaxed">{p.bio}</p>}
      </div>
    </div>
  )
}
