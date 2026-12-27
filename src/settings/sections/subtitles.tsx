import { ChevronRight } from "lucide-react"
import { Group, Pill, Row, Stepper, TurnRow } from "../controls"
import { openForm } from "../form-store"
import { t as tn, useLang, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { DEFAULT_SUB_LANGS, SUB_LANGS, type SubsCfg } from "@/lib/subs-pure"
import { SUB_SIZES, SUB_STYLE, setPrefs, usePrefs, type SubStyleKey } from "@/player/prefs"
import { subLook } from "@/player/subtitles"
import { subValue } from "@/player/panel-av"
import { langName } from "@/player/use-tracks"

const SAMPLE = ["This is how subtitles will look.", "هكذا ستظهر الترجمة."]

const saveSubs = (patch: Partial<SubsCfg>) => {
  const s = useApp.getState()
  s.setSettings({ subs: { ...s.settings.subs, ...patch } })
  return tn("settings.sources.saved")
}

function keyForm(key: "subdl" | "os") {
  openForm({
    title: tn(`settings.subs.${key}.title`), intro: tn(`settings.subs.${key}.intro`), submit: tn("settings.sources.save"),
    fields: [{ label: tn("settings.meta.apiKey"), value: useApp.getState().settings.subs?.[key], secret: true, optional: true }],
    run: ([v]) => saveSubs({ [key]: v || undefined }),
  })
}

function langsForm(langs: readonly string[]) {
  openForm({
    title: tn("settings.subs.langs.title"), intro: tn("settings.subs.langs.intro"), submit: tn("settings.sources.save"),
    fields: [{ label: tn("settings.subs.langs"), placeholder: "ar, en", value: langs.join(", ") }],
    run: ([v]) => {
      const list = v.toLowerCase().split(/[,\s]+/).filter(Boolean)
      const bad = list.find((l) => !(SUB_LANGS as readonly string[]).includes(l))
      if (bad) throw new Error(tn("settings.subs.langs.unknown", { code: bad }))
      return saveSubs({ langs: [...new Set(list)] })
    },
  })
}

/** Languages and online providers (the account's), and how subtitles look (this device's), with the look shown live at the foot of the screen. */
export default function SubtitlesSection() {
  const t = useT()
  const { lang: ui } = useLang()
  const subs = useApp((s) => s.settings.subs) ?? {}
  const p = usePrefs()
  const langs = subs.langs ?? DEFAULT_SUB_LANGS
  const look = subLook(p)
  const keyless = !subs.subdl && !subs.os
  const has = (k?: string) => t(k ? "settings.keySet" : "settings.noKey")
  const edit = (run: () => void) => <Pill onClick={run}>{t("settings.edit")}<ChevronRight className="rtl-flip" /></Pill>
  return (
    <div className="flex flex-col gap-4">
      <Group title={t("settings.subs.providers")} description={keyless ? <span className="text-accent-blue">{t("settings.subs.keyless")}</span> : undefined}>
        <Row label={t("settings.subs.langs")} description={langs.length ? t("settings.subs.langs.order", { list: langs.map((l) => langName(l, ui)).join(", ") }) : t("settings.subs.langs.none")}>{edit(() => langsForm(langs))}</Row>
        <Row label="SubDL" description={t("settings.subs.subdl.line", { key: has(subs.subdl) })} say={keyless ? "warn" : undefined}>{edit(() => keyForm("subdl"))}</Row>
        <Row label="OpenSubtitles" description={t("settings.subs.os.line", { key: has(subs.os) })} say={keyless ? "warn" : undefined}>{edit(() => keyForm("os"))}</Row>
        <TurnRow label={t("settings.subs.auto")} description={subs.auto && langs[0] ? t("settings.subs.auto.on", { lang: langName(langs[0], ui) }) : t("settings.off")} checked={!!subs.auto} onChange={(v) => saveSubs({ auto: v })} />
      </Group>
      <Group title={t("settings.subs.look")}>
        {(Object.keys(SUB_STYLE) as SubStyleKey[]).map((k) => (
          <Stepper key={k} label={t(`player.sub.${k}`)} description={t("settings.subs.step")} value={String(p[k])} options={(SUB_STYLE[k] as readonly (string | number | boolean)[]).map((v) => ({ value: String(v), label: subValue(k, v, t) }))}
            onChange={(v) => setPrefs({ [k]: (SUB_STYLE[k] as readonly (string | number | boolean)[]).find((x) => String(x) === v) })} />
        ))}
        <Stepper label={t("player.subSize")} description={t("settings.subs.step")} value={p.subSize as number} options={SUB_SIZES.map((n) => ({ value: n as number, label: `${n}%` }))} onChange={(v) => setPrefs({ subSize: v })} />
      </Group>
      <div aria-hidden className="set-preview relative flex h-[12.5rem] flex-col justify-end overflow-hidden bg-[#050a0d] px-[var(--gx)] pb-4 text-center">
        <span className="absolute start-[var(--gx)] top-3 text-xs font-semibold uppercase tracking-wider text-white/40">{t("settings.subs.preview")}</span>
        {SAMPLE.map((line) => <span key={line} dir="auto"><span className="rounded-[.15em] px-[.3em]" style={{ ...look.text, background: look.bg }}>{line}</span></span>)}
      </div>
    </div>
  )
}
