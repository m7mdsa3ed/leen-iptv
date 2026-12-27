import { useEffect, useMemo, useRef, useState } from "react"
import { useT } from "@/lib/i18n"
import { browserCaps } from "@/lib/stremio"
import { cn } from "@/lib/utils"
import { hasTrouble, shown } from "@/lib/stremio/core-pure"
import type { P } from "./use-player"
import { Chip, Row, Sheet, Tag } from "./ui"
import { describe } from "./util"

const GROUPS = ["4K", "1080p", "720p", "Other"]
const groupOf = (quality: string) => (GROUPS.includes(quality) ? quality : "Other")

/** What a Stremio title plays from, one to pick of several (tv/crates/leen/src/screens/streams.rs). Back leaves the player. */
export function Streams({ p }: { p: P }) {
  const t = useT()
  const s = p.S.stream
  const got = s.listed
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const id = requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[data-stream]")?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [got])
  const { title, sub } = describe(p.item, t)
  const all = useMemo(() => (got?.list ?? []).map((f) => ({ f, x: shown(f), bad: hasTrouble(f, browserCaps()) })), [got])
  const [only, setOnly] = useState("") // the quality listed; "" = all
  const there = GROUPS.filter((g) => all.some((a) => groupOf(a.x.quality) === g))
  const picked = there.includes(only) ? only : ""
  const list = picked ? all.filter((a) => groupOf(a.x.quality) === picked) : all
  return (
    <Sheet side="bottom" label={t("player.streams.title")} onClose={p.closeLayer} sref={ref}
      head={<div className="min-w-0 flex-1"><h2 className="pl-title pl-trunc">{t("player.streams.title")}</h2><div dir="auto" className="pl-note pl-trunc">{[title, sub].filter(Boolean).join("  ·  ")}</div></div>}>
      <div className="pl-sheet-body no-scrollbar">
        {!got && <p className="pl-note">{t("player.streams.asking")}</p>}
        {got && !got.list.length && <>
          <p>{t(got.err ? "player.streams.failed" : "player.streams.none")}</p>
          <p dir="auto" className="pl-note mt-1">{got.err || got.note || t("player.streams.noneWhy")}</p>
          <Chip on data-stream="" className="mt-4" onClick={s.retry}>{t("player.retry")}</Chip>
        </>}
        {there.length > 1 && <div data-nav-group className="pl-wrap mb-3">
          {["", ...there].map((g) => (
            <Chip key={g} on={g === picked} aria-pressed={g === picked} onClick={() => setOnly(g)}>
              {!g ? t("source.all") : g === "Other" ? t("player.streams.other") : g}
              <span className="opacity-60">{g ? all.filter((a) => groupOf(a.x.quality) === g).length : all.length}</span>
            </Chip>
          ))}
        </div>}
        {got && got.list.length > 0 && <div className="pl-list">
          {list.map(({ f, x, bad }, i) => {
            const best = f === all[0].f && all.length > 1 && !bad && x.seeders !== 0
            return <Row key={i} data-stream="" onClick={() => s.pick(f)}
              lead={<span dir="ltr" className="w-[4.5rem] shrink-0 text-start text-lg font-bold">{x.quality || "-"}</span>}
              label={[best && t("player.streams.best"), x.tags.join(" · ") || x.title].filter(Boolean).join(" · ")}
              detail={x.detail}
              trail={<>
                {bad && <Tag>{t("player.streams.mayNot")}</Tag>}
                <span className="flex min-w-[5.5rem] shrink-0 flex-col items-end">
                  {x.size && <bdi dir="ltr" className="font-semibold">{x.size}</bdi>}
                  {x.seeders !== undefined && <span className={cn("pl-row-detail", x.seeders === 0 && "!text-[#ff5f56] !opacity-100")}>{t("player.streams.seeders", { n: x.seeders })}</span>}
                  <span className="pl-row-detail">{x.from}</span>
                </span>
              </>} />
          })}
          {got.note && <p dir="auto" className="pl-note mt-2 ps-[.875rem]">{got.note}</p>}
        </div>}
      </div>
    </Sheet>
  )
}
