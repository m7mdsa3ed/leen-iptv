import { ChevronDown, ChevronUp, Download, Film, KeyRound, Layers, RefreshCw, Server, Star, Trash2, TriangleAlert, Tv, Users, type LucideIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { ConfirmButton, Group, Pill, Power, RoundButton, Row, ToggleRow } from "../controls"
import { openForm } from "../form-store"
import { YourFixes } from "../fix-file"
import { cacheCount, clearMetaCache } from "@/lib/meta/cache"
import { normalizeCfg } from "@/lib/meta"
import { PROVIDERS } from "@/lib/meta/providers"
import type { ProviderCfg } from "@/lib/meta/types"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"

const ICONS: Record<string, LucideIcon> = { tmdb: Film, watchmode: Tv, plex: Server }

/** A provider's key and, where it has them, its language and country (the TV app's `key_form`). The first key turns its provider on. */
function keyForm(c: ProviderCfg, name: string) {
  const country = (label: string) => ({ label: tn(label), placeholder: "US, GB, EG…", value: c.region, optional: true })
  openForm({
    title: name, intro: tn(`settings.meta.${c.id}Intro`), submit: tn("settings.sources.save"),
    fields: [
      { label: tn("settings.meta.apiKey"), value: c.key, secret: true, optional: true },
      ...(c.id === "tmdb" ? [{ label: tn("settings.meta.language"), placeholder: "en-US, ar-SA, fr-FR…", value: c.lang, optional: true }, country("settings.meta.regionAge")] : []),
      ...(c.id === "watchmode" ? [country("settings.meta.region")] : []),
    ],
    run: ([key, a, b]) => {
      const region = c.id === "watchmode" ? a : b
      const next: Partial<ProviderCfg> = { key: key || undefined, ...(c.id === "tmdb" ? { lang: a || undefined } : {}), ...(c.id === "tmdb" || c.id === "watchmode" ? { region: region?.toUpperCase() || undefined } : {}), ...(!c.key && key ? { enabled: true } : {}) }
      const s = useApp.getState()
      s.setSettings({ meta: normalizeCfg(s.settings.meta).map((x) => (x.id === c.id ? { ...x, ...next } : x)) })
      return tn("settings.sources.saved")
    },
  })
}

/** Movie/series info providers, tried top to bottom (first non-empty value per field wins; ratings from all are kept). */
export default function MetadataSection() {
  const { settings, setSettings } = useApp()
  const t = useT()
  const cfgs = normalizeCfg(settings.meta)
  const list = cfgs.filter((c) => c.id !== "xtream") // the source's own info has nothing to set
  const [cached, setCached] = useState<number>()
  useEffect(() => { void cacheCount().then(setCached) }, [])
  const save = (next: ProviderCfg[]) => setSettings({ meta: next })
  const patch = (id: string, p: Partial<ProviderCfg>) => save(cfgs.map((c) => (c.id === id ? { ...c, ...p } : c)))
  /** Among the ones listed: the source's own info keeps its place. */
  const move = (i: number, d: number) => {
    const a = list[i], b = list[i + d]
    if (b) save(cfgs.map((c) => (c === a ? b : c === b ? a : c)))
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("settings.meta.intro")}</p>
      <Group title={t("settings.meta.providers")}>
        {list.map((c, i) => {
          const p = PROVIDERS.find((x) => x.id === c.id)!
          const name = p.name
          const warn = c.enabled && !!p.needsKey && !c.key
          const line = [
            t(!c.enabled ? "settings.off" : warn ? "settings.meta.line.noKey" : "settings.on"),
            !warn && t(c.key ? "settings.meta.line.keySet" : "settings.meta.line.keyNone"),
            c.id === "tmdb" && t("settings.meta.line.lang", { lang: c.lang || "en-US" }),
            c.id === "tmdb" && c.region && t("settings.meta.line.region", { region: c.region }),
            c.id === "watchmode" && t("settings.meta.line.country", { country: c.region || "EG" }),
          ].filter(Boolean).join("  ·  ")
          return (
            <Row key={c.id} icon={ICONS[c.id] ?? Star} tone={warn ? "accent" : "ok"} label={`${fmt.number(i + 1)}. ${name}`} description={line} say={warn ? "warn" : undefined}>
              <Power on={c.enabled} label={t("settings.meta.use", { name })} onChange={(v) => patch(c.id, { enabled: v })} />
              <Pill onClick={() => keyForm(c, name)}><KeyRound />{t(c.key ? "settings.meta.changeKey" : "settings.meta.addKey")}</Pill>
              <RoundButton label={t("settings.meta.moveUp")} aria-disabled={i === 0} className={i === 0 ? "opacity-40" : ""} onClick={() => move(i, -1)}><ChevronUp /></RoundButton>
              <RoundButton label={t("settings.meta.moveDown")} aria-disabled={i === list.length - 1} className={i === list.length - 1 ? "opacity-40" : ""} onClick={() => move(i, 1)}><ChevronDown /></RoundButton>
            </Row>
          )
        })}
      </Group>
      <Group title={t("settings.meta.background")}>
        <ToggleRow icon={RefreshCw} label={t("settings.meta.auto")} description={t("settings.meta.auto.desc")} checked={settings.autoMeta !== false} onChange={(v) => setSettings({ autoMeta: v })} />
        <ToggleRow icon={Layers} label={t("settings.meta.posters.use")} description={t("settings.meta.posters.desc")} checked={settings.metaPosters !== false} onChange={(v) => setSettings({ metaPosters: v })} />
      </Group>
      <YourFixes />
      <Group title={t("settings.meta.cache")}>
        <ToggleRow icon={Users} label={t("settings.meta.shared")} description={t("settings.meta.shared.desc")} checked={settings.sharedMeta !== false} onChange={(v) => setSettings({ sharedMeta: v })} />
        <Row icon={Download} tone="plain" label={cached === undefined ? t("settings.meta.cache.counting") : fmt.plural("settings.meta.cache.count", cached)} description={t("settings.meta.cache.desc")}>
          {!!cached && <ConfirmButton confirmLabel={<><TriangleAlert />{t("settings.meta.cache.sure")}</>} onConfirm={() => void clearMetaCache().then(() => setCached(0))}><Trash2 />{t("settings.meta.cache.clear")}</ConfirmButton>}
        </Row>
      </Group>
    </div>
  )
}
