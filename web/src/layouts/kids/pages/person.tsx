import { useMemo } from "react"
import { UserRound } from "lucide-react"
import { Shell } from "@/components/tv/ui"
import { SkelRail } from "@/components/gtv"
import { usePersonPage } from "@/layouts/hooks/use-person"
import { useT } from "@/lib/i18n"
import { Head, Note, Row, Tile, useKidFilter } from "../parts"

/** Kids person page: a round photo and the name, then only the titles of theirs that are in the library and allowed. No biography, no outside links. */
export default function PersonPage({ id, name }: { id?: string; name?: string }) {
  const t = useT()
  const P = usePersonPage(id, name)
  const kid = useKidFilter()
  const library = useMemo(() => P.library.filter((x) => kid.show(x.item)), [P.library, kid])
  return (
    <Shell page="" title={P.name} sub>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] h-full overflow-y-auto ps-[var(--gs)] pe-[var(--gx)] pb-10">
        <Head title="" back={P.back} />
        <header className="kd-person m-rise">
          {P.info?.photo ? <img src={P.info.photo} alt="" decoding="async" className="kd-person-photo" /> : <span aria-hidden className="kd-person-photo grid place-items-center"><UserRound /></span>}
          <h1 dir="auto" className="kd-title">{P.name}</h1>
        </header>
        {P.loading ? <SkelRail /> : library.length ? (
          <Row title={t("kd.person.watch")} tone="sun">{library.map(({ item }) => <Tile key={item.id} item={item} onOpen={(i) => void P.open(i)} />)}</Row>
        ) : <Note title={t("kd.person.none")} />}
      </div>
    </Shell>
  )
}
