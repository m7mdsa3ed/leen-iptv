import { Trash2 } from "lucide-react"
import { Choice, Group, Pill, Row, SectionCard, Stepper, ToggleRow, TurnRow } from "../controls"
import { fmt, useLang, useT } from "@/lib/i18n"
import { useNotify } from "@/lib/notify"
import { FITS, SPEEDS, usePrefs, setPrefs } from "@/player/prefs"
import { PLAYER_BARS, PLAYER_PARTS, PLAYER_SIZES } from "@/player/studio"
import { langName } from "@/player/use-tracks"
import { useApp } from "@/lib/store"

export default function PlaybackSection() {
  const { settings, setSettings } = useApp()
  const t = useT()
  const { lang: ui } = useLang()
  const player = usePrefs() // the player's own preferences are this device's, not synced settings
  const next = settings.autoNext ?? true
  const audio = player.audioLang ? langName(player.audioLang, ui) : t("settings.playback.langs.own")
  const subs = player.subLang === "off" ? t("settings.playback.langs.off") : player.subLang ? langName(player.subLang, ui) : t("settings.playback.langs.none")
  const forget = () => { setPrefs({ audioLang: "", subLang: "" }); useNotify.getState().push({ title: t("settings.playback.langs.forgot") }) }
  const hidden = settings.playerHide ?? [] // ids this build does not know stay in it
  return (
    <div className="flex flex-col gap-4">
      <SectionCard>
        <Stepper label={t("player.speed")} description={t("settings.playback.speed.desc")} value={player.speed} wrap={false} options={SPEEDS.map((n) => ({ value: n as number, label: `${fmt.number(n)}x` }))} onChange={(speed) => setPrefs({ speed })} />
        <Stepper label={t("settings.playback.picture")} description={t("settings.playback.picture.desc")} value={player.fit} options={FITS.map((f, i) => ({ value: i, label: t(`player.fit.${f}`) }))} onChange={(fit) => setPrefs({ fit })} />
        <TurnRow label={t("settings.playback.autoNext")} description={t(next ? "settings.playback.autoNext.on" : "settings.playback.autoNext.off")} checked={next} onChange={(v) => setSettings({ autoNext: v })} />
        <TurnRow label={t("settings.playback.nextBanner")} description={t("settings.playback.nextBanner.desc")} checked={settings.nextBanner ?? true} onChange={(v) => setSettings({ nextBanner: v })} />
        <TurnRow label={t("settings.playback.clock")} description={t("settings.playback.clock.desc")} checked={player.clock} onChange={(v) => setPrefs({ clock: v })} />
        <Row label={t("settings.playback.langs")} description={t("settings.playback.langs.desc", { audio, subs })}><Pill onClick={forget}><Trash2 />{t("settings.playback.langs.forget")}</Pill></Row>
      </SectionCard>
      <Group title={t("settings.studio")} description={t("settings.studio.desc")}>
        <Choice label={t("settings.studio.size")} value={settings.playerSize ?? "normal"} options={PLAYER_SIZES.map((v) => ({ value: v, label: t(`settings.studio.size.${v}`) }))} onChange={(playerSize) => setSettings({ playerSize })} />
        <Choice label={t("settings.studio.bar")} value={settings.playerBar ?? "red"} options={PLAYER_BARS.map((v) => ({ value: v, label: t(`settings.studio.bar.${v}`) }))} onChange={(playerBar) => setSettings({ playerBar })} />
        {PLAYER_PARTS.map((id) => <ToggleRow key={id} label={t(`settings.studio.${id}`)} checked={!hidden.includes(id)} onChange={(on) => setSettings({ playerHide: on ? hidden.filter((x) => x !== id) : [...hidden, id] })} />)}
      </Group>
    </div>
  )
}
