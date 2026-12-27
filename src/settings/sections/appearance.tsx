import { Check } from "lucide-react"
import { Choice, Group, SectionCard, ToggleRow } from "../controls"
import { getOverride, setOverride, useMode, type Override } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { swatches, THEMES } from "@/lib/themes"
import { useIsDark } from "@/lib/theme"
import { LAYOUTS_META } from "@/lib/layouts"

/** Colour theme picker: one D-pad focusable chip per theme with its background / surface / accent swatches. */
function ThemeChips() {
  const t = useT()
  const { settings, setSettings } = useApp()
  const dark = useIsDark()
  const cur = settings.colorTheme ?? "default"
  return (
    <div role="radiogroup" aria-label={t("settings.theme.colors")} data-nav-group className="flex flex-wrap gap-2">
      {THEMES.map((th) => {
        const on = th.id === cur
        return (
          <button key={th.id} data-nav data-pill type="button" role="radio" aria-checked={on} onClick={() => !on && setSettings({ colorTheme: th.id === "default" ? undefined : th.id })} className={"flex items-center gap-2 rounded-full ps-3 pe-4 py-2 text-base " + (on ? "bg-accent-blue-container text-foreground" : "bg-surface-2 text-foreground")}>
            <span className="flex shrink-0" dir="ltr">{swatches(th, dark).map((c, i) => <span key={i} className="-ms-1 size-5 rounded-full first:ms-0" style={{ background: c, boxShadow: "0 0 0 2px var(--surface-2)" }} />)}</span>
            <span>{t(th.nameKey)}</span>
            {on && <Check className="size-4" />}
          </button>
        )
      })}
    </div>
  )
}

/** Language, theme, layout and browser mode. The TV app has none of these, so nothing in Settings opens this page: `#/settings/appearance` does. */
export default function AppearanceSection() {
  const { settings, setSettings } = useApp()
  const t = useT()
  const mode = useMode()
  const ov = getOverride()
  return (
    <div className="flex flex-col gap-4">
      <SectionCard>
        <Choice label={t("settings.language")} description={t("settings.language.desc")} value={settings.language} options={[{ value: "auto", label: t("settings.language.auto") }, { value: "en", label: "English" }, { value: "ar", label: "العربية (مصر)" }]} onChange={(v) => setSettings({ language: v })} />
        <Choice label={t("settings.display.theme")} description={t("settings.display.theme.desc")} value={settings.theme} options={[{ value: "system", label: t("settings.display.theme.system") }, { value: "dark", label: t("settings.display.theme.dark") }, { value: "light", label: t("settings.display.theme.light") }]} onChange={(v) => setSettings({ theme: v })} />
        <div data-set-choice>
          <div className="text-base font-medium">{t("settings.theme.colors")}</div>
          <div className="mb-3 text-sm text-muted-foreground">{t("settings.theme.colors.desc")}</div>
          <ThemeChips />
        </div>
        <Choice label={t("settings.display.layout")} description={t(`nav.layout.${settings.layout}.desc`)} value={settings.layout} options={LAYOUTS_META.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => setSettings({ layout: v })} />
      </SectionCard>
      <Group title={t("settings.about.device")}>
        <Choice<Override> label={t("settings.display.mode")} description={t("settings.display.mode.desc", { mode: t(`settings.mode.${mode}`), how: t(ov === "auto" ? "settings.display.mode.auto" : "settings.display.mode.manual") })} value={ov} options={(["auto", "tv", "desktop", "mobile"] as const).map((v) => ({ value: v, label: t(`settings.mode.${v}`) }))} onChange={setOverride} />
        {mode === "tv" && <Choice label={t("settings.display.tvSize")} value={settings.tvScale} options={[{ value: 0.8, label: t("settings.display.tvSize.small") }, { value: 1, label: t("settings.display.tvSize.normal") }, { value: 1.2, label: t("settings.display.tvSize.large") }, { value: 1.4, label: t("settings.display.tvSize.xl") }]} onChange={(v) => setSettings({ tvScale: v })} />}
        <Choice label={t("settings.keyboard")} description={t("settings.keyboard.desc")} value={settings.keyboard ?? "auto"} options={[{ value: "auto", label: t("settings.keyboard.auto") }, { value: "on", label: t("settings.keyboard.on") }, { value: "off", label: t("settings.keyboard.off") }]} onChange={(v) => setSettings({ keyboard: v })} />
        <ToggleRow label={t("settings.display.splashSound")} description={t("settings.display.splashSound.desc")} checked={settings.splashSound !== false} onChange={(v) => setSettings({ splashSound: v })} />
      </Group>
    </div>
  )
}
