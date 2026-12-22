import { Field, Pill, Row, SectionCard, Segmented, ToggleRow } from "../controls"
import { useT } from "@/lib/i18n"
import { micSupported } from "@/lib/media/mic"
import { useRoute } from "@/lib/nav"
import { useApp } from "@/lib/store"
import { useAskCfg, VOICES } from "@/voice/store"

/** Ask Leen: how it reaches Gemini, the voice, the microphone, the saved chats. Everything here stays on this device (voice/store.ts). */
export default function AssistantSection() {
  const t = useT()
  const cfg = useAskCfg()
  const set = useAskCfg.setState
  const go = useRoute((s) => s.go)
  const spot = useApp((s) => s.settings.layout === "spotlight")
  return (
    <div className="flex flex-col gap-4">
      {!spot && <SectionCard><p>{t("settings.ask.layout")}</p></SectionCard>}
      <SectionCard title={t("settings.ask.how")} description={t("settings.ask.how.desc")}>
        <Field label={t("settings.ask.key")} hint={t("settings.ask.key.hint")} type="password" dir="ltr" autoComplete="off" value={cfg.key} onChange={(v) => set({ key: v.trim() })} />
        <Field label={t("settings.ask.url")} hint={t("settings.ask.url.hint")} type="url" dir="ltr" autoComplete="off" value={cfg.tokenUrl} onChange={(v) => set({ tokenUrl: v.trim() })} />
        <Field label={t("settings.ask.secret")} type="password" dir="ltr" autoComplete="off" value={cfg.secret} onChange={(v) => set({ secret: v.trim() })} />
      </SectionCard>
      <SectionCard>
        <Row label={t("settings.ask.voice")} stack>
          <Segmented label={t("settings.ask.voice")} value={cfg.voice} options={[{ value: "", label: t("settings.ask.voice.default") }, ...VOICES.map((v) => ({ value: v as string, label: v }))]} onChange={(voice) => set({ voice })} />
        </Row>
        {micSupported()
          ? <ToggleRow label={t("settings.ask.mic")} description={t("settings.ask.mic.desc")} checked={cfg.mic} onChange={(mic) => set({ mic })} />
          : <Row label={t("settings.ask.mic")} description={t("settings.ask.mic.tv")} />}
        <Row label={t("settings.ask.chats")} description={t("settings.ask.chats.desc")}><Pill onClick={() => go("chats")}>{t("settings.ask.chats.open")}</Pill></Row>
      </SectionCard>
    </div>
  )
}
