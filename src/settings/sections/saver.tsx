import { Eye } from "lucide-react"
import { Choice, Pill, SectionCard } from "../controls"
import { saverMinutes, startSaver } from "@/components/tv/screensaver"
import { fmt, useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"

export default function SaverSection() {
  const t = useT()
  const { settings, setSettings } = useApp()
  return (
    <div className="flex flex-col gap-4">
      <SectionCard>
        <Choice label={t("settings.saver.after")} description={t("settings.saver.after.desc")} value={saverMinutes(settings.screensaver)} options={[0, 2, 5, 10, 30].map((n) => ({ value: n, label: n ? t("settings.saver.min", { n: fmt.number(n) }) : t("settings.off") }))} onChange={(v) => setSettings({ screensaver: v })} />
      </SectionCard>
      <SectionCard>
        <Choice label={t("settings.saver.style")} description={t("settings.saver.style.desc")} value={settings.saverStyle ?? "art"} options={[{ value: "art", label: t("settings.saver.art") }, { value: "clock", label: t("settings.saver.clock") }]} onChange={(v) => setSettings({ saverStyle: v })} />
      </SectionCard>
      <Pill className="mt-2 self-start" onClick={startSaver}><Eye />{t("settings.saver.preview")}</Pill>
    </div>
  )
}
