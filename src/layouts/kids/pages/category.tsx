import { useMemo } from "react"
import { Pending, Shell, VGrid } from "@/components/tv/ui"
import { useCategory } from "@/layouts/hooks/use-category"
import { useKindPending } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { Head, Note, NotForKids, Tile, useKidFilter } from "../parts"

const parse = (id: string) => { const n = id.indexOf("|"); return { kind: (id.slice(0, n) === "series" ? "series" : "movie") as "movie" | "series", group: id.slice(n + 1) } }

/** Kids category page (route id `${kind}|${category}`). A locked or adult category is never opened here (not even with the PIN): a friendly note and Back. */
export default function CategoryPage({ id }: { id: string }) {
  const kid = useKidFilter()
  const { kind, group } = parse(id)
  if (!kid.group(kind, group)) return <NotForKids page={kind === "movie" ? "movies" : "series"} />
  return <Category id={id} />
}

function Category({ id }: { id: string }) {
  const t = useT()
  const C = useCategory(id)
  const kid = useKidFilter()
  const mode = useMode()
  const pending = useKindPending(C.kind)
  const items = useMemo(() => C.items.filter(kid.show), [C.items, kid])
  const minW = mode === "tv" ? 250 : mode === "mobile" ? 140 : 200
  return (
    <Shell page={C.kind === "movie" ? "movies" : "series"} title={C.group} sub>
      {C.status !== "ready" || pending ? <Pending shape="posters" minW={minW} /> : !C.ok ? null : (
        <VGrid items={items} minW={minW} label={64} resetKey={C.sort} className="under-top"
          render={(i) => <Tile key={i.id} item={i} fluid pct={C.pct(i)} onOpen={C.open} />}
          head={<>
            <Head title={C.group} line={t("kd.count", { n: items.length })} tone="coral" back={C.back} />
            {!items.length && <Note title={t("kd.browse.emptyTitle")} text={t("kd.browse.emptyText")} />}
          </>} />
      )}
    </Shell>
  )
}
