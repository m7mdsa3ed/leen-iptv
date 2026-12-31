import { useEffect, useState } from "react"
import { CircleCheck, CirclePlay, CircleX, Clock, Download, HardDrive, Info, Monitor, RefreshCw } from "lucide-react"
import { Group, Pill, Row } from "../controls"
import tmdbLogo from "@/assets/tmdb.svg"
import pkg from "../../../package.json"
import { useCatalog } from "@/lib/catalog"
import { useMode } from "@/lib/device"
import { fmt, t, useT } from "@/lib/i18n"
import { applyUpdate, canCheck, checkForUpdate, usePwa } from "@/lib/pwa"
import { useSources } from "@/lib/sources"
import { usePlaybackPresence, useSync } from "@/lib/sync"

const mb = (n: number) => t("settings.about.mb", { n: fmt.number(Math.round(n / 104857.6) / 10) })
const ua = () => {
  const u = navigator.userAgent
  return (u.match(/(Web0S|webOS|SmartTV|Android|iPhone|iPad|Windows|Macintosh|Linux)[^;)]*/i)?.[0] ?? "") + " / " + (u.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/)?.[0] ?? "")
}

/** "Check for updates": the installed web app's new builds come through its worker. */
function Updates() {
  const t = useT()
  const phase = usePwa((s) => s.phase)
  const [state, setState] = useState<"idle" | "checking" | "current" | "failed">("idle")
  const busy = state === "checking" || phase === "downloading" || phase === "applying"
  const check = () => {
    setState("checking")
    checkForUpdate().then((found) => setState(found ? "idle" : "current"), () => setState("failed"))
  }
  const text = phase === "ready" ? "settings.about.update.ready" : phase !== "idle" ? "settings.about.update.downloading" : `settings.about.update.${state}` as const
  return (
    <Row icon={Download} tone="plain" label={t("settings.about.update")} description={t(text)} bad={state === "failed" && phase === "idle"}>
      {phase === "ready"
        ? <Pill onClick={applyUpdate}><RefreshCw />{t("settings.about.update.reload")}</Pill>
        : <Pill disabled={busy} onClick={check}><RefreshCw />{t("settings.about.checkGo")}</Pill>}
    </Row>
  )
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
        {canCheck() && <Updates />}
      </Group>
      <Group title={t("settings.about.credits")}>
        {/* TMDB's own logo and wording, which their terms ask for */}
        <div dir="ltr" lang="en" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <img src={tmdbLogo} alt="TMDB" className="h-4 w-auto" />
          <p className="text-sm text-muted-foreground">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </div>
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
