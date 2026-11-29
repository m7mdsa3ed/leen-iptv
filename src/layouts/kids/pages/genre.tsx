import { useMemo } from "react"
import { Pending, Shell, VGrid } from "@/components/tv/ui"
import { SkelGrid } from "@/components/gtv"
import { useGenre } from "@/layouts/hooks/use-genre"
import { useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { Chips, Head, Note, NotForKids, Tile, useKidFilter } from "../parts"
import { isAdultText } from "../safe"

/** Kids genre page (route id `${kind}|${genre}`): popular titles of the genre that are in the library and allowed, your categories named like it as big buttons. Adult genres (horror...) are not opened. */
export default function GenrePage({ id }: { id: string }) {
  const genre = id.slice(id.indexOf("|") + 1)
  if (isAdultText(genre)) return <NotForKids page={id.startsWith("series|") ? "series" : "movies"} />
  return <Genre id={id} />
}

function Genre({ id }: { id: string }) {
  const t = useT()
  const G = useGenre(id)
  const kid = useKidFilter()
  const mode = useMode()
  const items = useMemo(() => (G.available ? G.items.filter(kid.show) : []), [G.items, G.available, kid])
  const related = useMemo(() => G.related.filter((g) => kid.group(G.kind, g)).map((g) => ({ key: g, label: g })), [G.related, G.kind, kid])
  const minW = mode === "tv" ? 250 : mode === "mobile" ? 140 : 200
  return (
    <Shell page={G.kind === "movie" ? "movies" : "series"} title={G.genre} sub>
      {G.status !== "ready" ? <Pending /> : (
        <VGrid items={items} minW={minW} label={64} className="under-top"
          render={(i) => <Tile key={i.id} item={i} fluid pct={G.pct(i) || undefined} onOpen={G.open} />}
          head={<>
            <Head title={G.genre} line={G.available ? t("kd.count", { n: items.length }) : undefined} tone="grass" back={G.back} />
            {related.length > 0 && <Chips items={[{ key: "", label: G.genre }, ...related]} active="" label={t("kd.genre.related")} onPick={(k) => k && G.openCategory(k)} />}
            {!items.length && (G.loading ? <SkelGrid /> : <Note title={t("kd.browse.emptyTitle")} text={G.available ? t("kd.browse.emptyText") : t("kd.genre.askGrownUp")} />)}
          </>} />
      )}
    </Shell>
  )
}
