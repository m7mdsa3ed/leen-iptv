import { History, KeyRound, SlidersHorizontal } from "lucide-react"
import { Pill, Row, SectionCard } from "../controls"
import { openForm } from "../form-store"
import { McpCard } from "./mcp"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { useApp } from "@/lib/store"
import { useChats } from "@/voice/chats"
import { useAskCfg, VOICES } from "@/voice/store"

/** The TV app's voice form (tv/crates/leen/src/screens/settings_pages.rs, `voice_form`). */
function voiceForm() {
  const cfg = useAskCfg.getState()
  openForm({
    title: tn("settings.ask.voice"), intro: tn("settings.ask.how.desc"), submit: tn("settings.sources.save"),
    fields: [
      { label: tn("settings.ask.key"), placeholder: "AIza…", value: cfg.key, secret: true, optional: true },
      { label: tn("settings.ask.url"), placeholder: "http://192.168.1.10:8787/token", value: cfg.tokenUrl, type: "url", optional: true },
      { label: tn("settings.ask.secret"), value: cfg.secret, secret: true, optional: true },
      { label: tn("settings.ask.voiceName"), placeholder: "e.g. Kore, Puck, Charon", value: cfg.voice, optional: true },
    ],
    run: ([key, tokenUrl, secret, name]) => {
      const voice = VOICES.find((v) => v.toLowerCase() === name.toLowerCase())
      if (name && !voice) throw new Error(tn("settings.ask.voice.unknown", { list: VOICES.join(", ") }))
      useAskCfg.setState({ key, tokenUrl, secret, voice: voice ?? "" })
      return tn("settings.sources.saved")
    },
  })
}

/** Ask Leen: the saved chats, how it reaches Gemini, the voice and the TVs' MCP servers. All but the last stays on this device (voice/store.ts). */
export default function AssistantSection() {
  const t = useT()
  const cfg = useAskCfg()
  const go = useRoute((s) => s.go)
  const me = useApp((s) => s.profileId ?? "")
  const n = useChats((s) => s.list.filter((c) => c.profile === me).length)
  const setSettings = useApp((s) => s.setSettings)
  const spot = useApp((s) => s.settings.layout === "spotlight")
  return (
    <div className="flex flex-col gap-4">
      {!spot && <SectionCard><Row label={t("settings.ask.layout")}><Pill onClick={() => setSettings({ layout: "spotlight" })}>{t("settings.ask.layout.go")}</Pill></Row></SectionCard>}
      <SectionCard>
        <Row icon={History} label={t("settings.ask.chats")} description={fmt.plural("settings.ask.chats.kept", n)}><Pill onClick={() => go("chats")}><History />{t("settings.open")}</Pill></Row>
        <Row icon={KeyRound} color="#ff5436" label="Gemini Live" description={cfg.key ? t("settings.ask.how.key") : cfg.tokenUrl ? t("settings.ask.how.url", { url: cfg.tokenUrl }) : t("settings.ask.how.none")}>
          <Pill onClick={voiceForm}><SlidersHorizontal />{t("settings.ask.setup")}</Pill>
        </Row>
      </SectionCard>
      <McpCard />
    </div>
  )
}
