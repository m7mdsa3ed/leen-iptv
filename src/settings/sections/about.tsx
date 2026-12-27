import { useEffect, useState } from "react"
import { CircleCheck, CirclePlay, CircleX, Clock, HardDrive, Info, Monitor, RefreshCw } from "lucide-react"
import { Group, Pill, Row } from "../controls"
import pkg from "../../../package.json"
import { useCatalog } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { fmt, t, useT } from "@/lib/i18n"
import { useSources } from "@/lib/sources"
import { usePlaybackPresence, useSync } from "@/lib/sync"

const mb = (n: number) => t("settings.about.mb", { n: fmt.number(Math.round(n / 104857.6) / 10) })
const ua = () => {
  const u = navigator.userAgent
  return (u.match(/(Web0S|webOS|SmartTV|Android|iPhone|iPad|Windows|Macintosh|Linux)[^;)]*/i)?.[0] ?? "") + " / " + (u.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/)?.[0] ?? "")
}

export default function AboutSection() {
  const t = useT()
  const mode = useMode()
  const sources = useSources()
  const stat = useCatalog((s) => s.sources)
  const sync = useSync()
  const presence = usePlaybackPresence()
  const [store, setStore] = useState("")
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => e.usage != null && setStore(e.quota ? t("settings.about.storageOf", { used: mb(e.usage), total: mb(e.quota) }) : mb(e.usage))).catch(() => {})
  }, [])
  const checking = sources.some((s) => stat[s.id]?.status === "loading")
  return (
    <div className="flex flex-col gap-4">
      <Group title={t("settings.about.health")}>
        {sources.map((s) => {
          const st = stat[s.id]
          const bad = st?.status === "error"
          return <Row key={s.id} icon={bad ? CircleX : st?.status === "ready" ? CircleCheck : Clock} tone={bad ? "bad" : st?.status === "ready" ? "ok" : "plain"} label={<bdi>{s.name}</bdi>} description={bad ? st.msg : st?.status === "ready" ? t("settings.about.ok") : st?.status === "loading" ? t("settings.about.checking") : t("settings.about.notLoaded")} bad={bad} />
        })}
        <Row icon={RefreshCw} tone="plain" label={t("settings.about.check")} description={t(sources.length ? "settings.about.health.desc" : "settings.about.noSources")}>
          <Pill disabled={checking || !sources.length} onClick={() => { for (const s of sources) void useCatalog.getState().retry(s.id) }}><RefreshCw />{t("settings.about.checkGo")}</Pill>
        </Row>
      </Group>
      <Group title={t("settings.about.device")}>
        <Row icon={Info} tone="plain" label={t("settings.about.versionRow")} description={`Leen TV ${pkg.version}`} />
        <Row icon={Monitor} tone="plain" label={t("settings.about.deviceRow")} description={<span dir="ltr" className="inline-block">{ua()} ({t(`settings.mode.${mode}`)})</span>} />
        {store && <Row icon={HardDrive} tone="plain" label={t("settings.about.storage")} description={store} />}
      </Group>
      {sync.session && (
        <Group title={t("settings.about.playing")}>
          {presence.devices.map((d) => (
            <Row key={`${d.device_id}:${d.item_id}`} icon={CirclePlay} label={`${d.device_name}: ${d.item_name}`} description={[d.profile_name, t(`sync.presence.${d.status}`), d.duration > 0 && `${fmt.duration(d.position)} / ${fmt.duration(d.duration)}`].filter(Boolean).join("  ·  ")} />
          ))}
          {!presence.devices.length && <Row icon={Monitor} tone="plain" label={t(presence.error ? "settings.about.playing.unknown" : presence.seen ? "settings.about.playing.none" : "settings.about.playing.asking")} description={presence.error ?? t(presence.seen ? "settings.about.playing.none.desc" : "settings.about.playing.asking.desc")} />}
        </Group>
      )}
    </div>
  )
}
