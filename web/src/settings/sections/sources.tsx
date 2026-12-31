import { ChevronDown, ChevronUp, Link2, Plus, RefreshCw, Server, SlidersHorizontal, Trash2, TriangleAlert, Tv } from "lucide-react"
import { useState } from "react"
import { Pill, Power, RoundButton, Row, SectionCard } from "../controls"
import { openForm, type FormField } from "../form-store"
import { checkSource, useCatalog } from "@/lib/catalog"
import { normServer } from "@/lib/jellyfin"
import { explain } from "@/lib/net"
import type { Source } from "@/lib/types"
import { useRoute } from "@/lib/nav"
import { useNotify } from "@/lib/notify"
import { t as tn, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { known, withMeta } from "@/lib/sources"
import { checkTorrentServer, stremioEnded } from "@/lib/stremio"
import { addonUrl, serverUrl } from "@/lib/stremio/core-pure"
import { stremioForm } from "../stremio-sign-in"

const http = (v: string) => /^https?:\/\/\S+/i.test(v)
const bare = (v: string) => v.replace(/\/+$/, "")

/** The TV app's edit form (tv/crates/leen/src/screens/setup.rs, `edit_form`): the name and, where a person typed them, the address and the sign-in.
    It is saved once the source answers, and a new address or sign-in loads the source again. */
function editSource(s: Source) {
  const field = (key: string, value = "", more?: Partial<FormField>): FormField => ({ label: tn(key), value, ...more })
  const name = field("settings.sources.name", s.name)
  const server = field("settings.sources.f.server", s.server)
  const fields = s.type === "m3u" ? [name, field("settings.sources.f.url", s.url, { type: "url" }), field("settings.sources.f.epg", s.epgUrl, { type: "url", optional: true, placeholder: "http://…/xmltv.xml.gz" })]
    : s.type === "stream" ? [name, field("settings.sources.f.stream", s.url, { type: "url" })]
    : s.type === "stremio" ? [name, field("settings.sources.f.addons", s.addons?.join(" "), { optional: !!s.login }), field("settings.sources.f.torrentServer", s.torrentServer, { optional: true, placeholder: "http://127.0.0.1:11470" })]
    : s.type === "xtream" ? [name, field("settings.sources.f.server", s.server, { type: "url" }), field("settings.sources.f.user", s.user), field("settings.sources.f.pass", s.pass, { secret: true })]
      : s.type === "jellyfin" ? [name, { ...server, type: "url" as const }]
        : [name]
  /** What the form changes, or a word on what is wrong. */
  const build = ([name, a = "", user = "", pass = ""]: string[]): Partial<Source> => {
    if (s.type === "plex") return { name }
    if (s.type === "stremio") {
      // the account's addons come by themselves; the links here are added to them
      const addons = [...new Set(a.split(/\s+/).filter(Boolean).map(addonUrl))]
      if (!addons.length && !s.login) throw new Error(tn("settings.sources.err.url"))
      return { name, addons, torrentServer: user.trim() ? serverUrl(user) : undefined } // the third field
    }
    if (!http(a)) throw new Error(tn("settings.sources.err.url"))
    if (s.type === "m3u") return { name, url: a, epgUrl: user || undefined }
    if (s.type === "stream") return { name, url: a }
    if (s.type === "xtream") return { name, server: bare(a), user, pass }
    // the home and outside addresses are kept beside the one in use, and picked from: the one edited here changes there too
    const server = normServer(a), old = s.server
    return { name, server, ...(s.localServer === old && old ? { localServer: server } : {}), ...(s.remoteServer === old && old ? { remoteServer: server } : {}) }
  }
  openForm({
    title: tn("settings.sources.edit"), intro: tn(`settings.sources.intro.${s.type}${s.type === "stremio" && s.login ? "Account" : ""}`), submit: tn("settings.sources.save"), fields,
    also: s.type === "stremio" ? { label: tn("settings.stremio.title"), open: () => useRoute.getState().replace("settings", { sec: "stremio", id: s.id }) } : undefined,
    run: async (values) => {
      const next = build(values)
      // a stream's channel carries the source's name, so a new name loads it again too
      const same = (Object.keys(next) as (keyof Source)[]).every((k) => (k === "name" && s.type !== "stream") || String(next[k] ?? "") === String(s[k] ?? ""))
      // worded here: the form takes a network TypeError for the sync server's
      if (next.torrentServer && next.torrentServer !== s.torrentServer) await checkTorrentServer(next.torrentServer)
      if (!same) await checkSource({ ...s, ...next }, useApp.getState().settings.proxy).catch((e) => { throw new Error(explain(e, "Edit source")) })
      useApp.getState().updateSource(s.id, next)
      if (!same) { useCatalog.getState().forget(s.id); void useCatalog.getState().retry(s.id) }
      return tn("settings.sources.savedName", { name: next.name! })
    },
  })
}

export default function SourcesSection() {
  const t = useT()
  const sources = useApp((s) => s.sources)
  const { updateSource, moveSource, removeSource } = useApp()
  const stat = useCatalog((s) => s.sources)
  const go = useRoute((s) => s.go)
  const reset = useRoute((s) => s.reset)
  const [sure, setSure] = useState<string | null>(null) // the source waiting for a second OK
  const remove = (s: Source) => {
    setSure(null)
    useCatalog.getState().forget(s.id)
    removeSource(s.id)
    useNotify.getState().push({ title: t("settings.sources.removed", { name: s.name }) })
    if (sources.length === 1) reset("sources")
  }
  return (
    <div className="flex flex-col gap-4">
      <SectionCard>
        {sources.map((raw, i) => {
          const s = withMeta(raw)
          const st = stat[s.id]
          const ours = known(s) // one saved by a newer build is kept and can only be moved or removed
          const failed = s.enabled && st?.status === "error"
          const ready = s.enabled && st?.status === "ready"
          const kind = s.type === "plex" ? "Plex" : s.type === "jellyfin" ? "Jellyfin" : s.type === "stremio" ? "Stremio" : ours ? "IPTV" : s.type
          const status = !ours ? t("settings.sources.unknown") : !s.enabled ? t("settings.sources.disabled") : ready ? t("settings.sources.ready") : failed ? t("settings.sources.failed", { why: st.msg }) : t("settings.sources.loading")
          return (
            <Row key={s.id} icon={s.type === "plex" || s.type === "jellyfin" ? Server : Tv} color={s.color} label={<bdi>{s.name}</bdi>} description={[kind, s.login?.email, status].filter(Boolean).join(" · ")} say={failed ? "bad" : ready ? "ok" : undefined}>
              {sure !== s.id && s.type === "stremio" && stremioEnded(s.id) && <Pill variant="primary" onClick={() => stremioForm(s.id)}><Link2 />{t("settings.sources.signInAgain")}</Pill>}
              {sure !== s.id && <>
                {failed ? <Pill onClick={() => void useCatalog.getState().retry(s.id)}><RefreshCw />{t("settings.sources.reconnect")}</Pill> : <>
                  <RoundButton label={t("settings.sources.moveUp")} aria-disabled={i === 0} className={i === 0 ? "opacity-40" : ""} onClick={() => i > 0 && moveSource(s.id, -1)}><ChevronUp /></RoundButton>
                  <RoundButton label={t("settings.sources.moveDown")} aria-disabled={i === sources.length - 1} className={i === sources.length - 1 ? "opacity-40" : ""} onClick={() => i < sources.length - 1 && moveSource(s.id, 1)}><ChevronDown /></RoundButton>
                </>}
                {ours && <>
                  <Pill onClick={() => editSource(raw)}><SlidersHorizontal />{t("settings.edit")}</Pill>
                  <Power on={s.enabled} label={`${s.name}: ${t("settings.sources.enabled")}`} onChange={(v) => updateSource(s.id, { enabled: v })} />
                </>}
              </>}
              <Pill variant={sure === s.id ? "primary" : "ghost"} onBlur={() => setSure(null)} onClick={() => (sure === s.id ? remove(s) : setSure(s.id))}>
                {sure === s.id ? <><TriangleAlert />{t("settings.sources.removeConfirm")}</> : <><Trash2 />{t("settings.sources.remove")}</>}
              </Pill>
            </Row>
          )
        })}
        <Row icon={Plus} label={t("settings.sources.add")} description={t("settings.sources.add.desc")}><Pill onClick={() => go("sources")}><Plus />{t("settings.sources.addGo")}</Pill></Row>
      </SectionCard>
    </div>
  )
}
