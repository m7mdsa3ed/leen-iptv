import { ChevronDown, ChevronUp, CirclePlay, Film, Sparkles, Star, Tv } from "lucide-react"
import { Choice, Group, Power, RoundButton, Row, SectionCard } from "../controls"
import { HOME_ROWS } from "@/layouts/home-data"
import { CARD_SIZES } from "@/lib/cards"
import { useLayoutId } from "@/layouts"
import { useT } from "@/lib/i18n"
import { catNavOf, useApp } from "@/lib/store"

const ROW_ICON = { cont: CirclePlay, favs: Star, live: Tv, added: Sparkles, movies: Film, series: Tv } as const

/** Home rows: move up / down and show / hide. Stored as an order list (missing rows go last) plus a hidden list. */
function HomeRows() {
  const t = useT()
  const { settings, setSettings } = useApp()
  const saved = (settings.homeOrder ?? []).filter((k): k is (typeof HOME_ROWS)[number] => HOME_ROWS.includes(k as never))
  const order = [...saved, ...HOME_ROWS.filter((k) => !saved.includes(k))]
  const hide = settings.homeHide ?? []
  const move = (i: number, d: number) => {
    if (!order[i + d]) return
    const o = [...order]
    ;[o[i], o[i + d]] = [o[i + d], o[i]]
    setSettings({ homeOrder: o })
  }
  return (
    <Group title={t("settings.homeRows")}>
      {order.map((k, i) => {
        const on = !hide.includes(k), name = t(`settings.homeRows.${k}`)
        return (
          <Row key={k} icon={ROW_ICON[k]} tone={on ? "accent" : "plain"} label={name} description={t(`settings.homeRows.${k}.desc`)}>
            <RoundButton label={t("settings.homeRows.up")} aria-disabled={i === 0} className={i === 0 ? "opacity-40" : ""} onClick={() => move(i, -1)}><ChevronUp /></RoundButton>
            <RoundButton label={t("settings.homeRows.down")} aria-disabled={i === order.length - 1} className={i === order.length - 1 ? "opacity-40" : ""} onClick={() => move(i, 1)}><ChevronDown /></RoundButton>
            <Power on={on} label={name} onChange={(v) => setSettings({ homeHide: v ? hide.filter((x) => x !== k) : [...hide, k] })} />
          </Row>
        )
      })}
    </Group>
  )
}

export default function BrowsingSection() {
  const { settings, setSettings } = useApp()
  const spot = useLayoutId() === "spotlight"
  const t = useT()
  return (
    <div className="flex flex-col gap-4">
      {spot && (
        <SectionCard>
          <Choice label={t("settings.pickOnFocus")} description={t("settings.pickOnFocus.desc")} value={settings.pickOnFocus ? 1 : 0} options={[{ value: 0, label: t("settings.pickOnFocus.ok") }, { value: 1, label: t("settings.pickOnFocus.rest") }]} onChange={(v) => setSettings({ pickOnFocus: v === 1 })} />
        </SectionCard>
      )}
      <SectionCard>
        <Choice label={t("settings.catnav")} description={t("settings.catnav.desc")} value={catNavOf(settings)} options={[{ value: "sidebar", label: t("settings.catnav.sidebar") }, { value: "bar", label: t("settings.catnav.bar") }]} onChange={(v) => setSettings({ catNav: v })} />
      </SectionCard>
      <SectionCard>
        <Choice label={t("settings.startPage")} description={t("settings.startPage.desc")} value={settings.startPage ?? "home"} options={(["home", "live", "movies", "series"] as const).map((v) => ({ value: v, label: t(`settings.startPage.${v}`) }))} onChange={(v) => setSettings({ startPage: v })} />
      </SectionCard>
      <SectionCard>
        <Choice label={t("settings.cardSize")} description={t("settings.cardSize.desc")} value={settings.cardSize ?? "normal"} options={CARD_SIZES.map((v) => ({ value: v, label: t(`settings.cardSize.${v}`) }))} onChange={(v) => setSettings({ cardSize: v })} />
      </SectionCard>
      <SectionCard>
        <Choice label={t("settings.cardInfo")} description={t("settings.cardInfo.desc")} value={settings.cardInfo ?? "show"} options={(["show", "hide"] as const).map((v) => ({ value: v, label: t(`settings.cardInfo.${v}`) }))} onChange={(v) => setSettings({ cardInfo: v })} />
      </SectionCard>
      <SectionCard>
        <Choice label={t("settings.display.motion")} description={t("settings.display.motion.desc")} value={settings.motion} options={(["full", "reduced", "off"] as const).map((v) => ({ value: v, label: t(`settings.display.motion.${v}`) }))} onChange={(v) => setSettings({ motion: v })} />
      </SectionCard>
      <HomeRows />
    </div>
  )
}
