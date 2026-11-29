import { useState } from "react"
import { Pill, Row, SectionCard, ToggleRow } from "../controls"
import { useApp } from "@/lib/store"
import { useT } from "@/lib/i18n"
import { notificationPermission, notificationsSupported, requestNotifications } from "@/lib/notify"

type N = NonNullable<ReturnType<typeof useApp.getState>["settings"]["notify"]>

/** Settings > Notifications: master switch and system permission (this device), one switch per kind (synced with the account). Alerts only fire while the app is open. */
export default function NotificationsSection() {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const n = settings.notify ?? {}
  const save = (p: Partial<N>) => setSettings({ notify: { ...n, ...p } })
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() => notificationPermission())
  const permText = perm === "granted" ? t("settings.notify.permission.granted") : perm === "denied" ? t("settings.notify.permission.denied") : perm === "unsupported" ? t("settings.notify.permission.unsupported") : t("settings.notify.permission.default")
  const askPerm = async () => setPerm(notificationsSupported() ? await requestNotifications() : "unsupported")
  const on = !settings.notifyOff

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("settings.notify.intro")}</p>
      <SectionCard title={t("settings.sec.notifications")}>
        <ToggleRow label={t("settings.notify.master")} description={t("settings.notify.master.desc")} checked={on} onChange={(v) => setSettings({ notifyOff: !v })} />
        {perm !== "unsupported" && (
          <Row label={t("settings.notify.allow")} description={permText}>
            {perm !== "granted" && <Pill onClick={() => void askPerm()}>{t("settings.notify.allow")}</Pill>}
          </Row>
        )}
      </SectionCard>
      {on && (
        <SectionCard title={t("settings.notify.shows")}>
          <ToggleRow label={t("settings.notify.episodes")} description={t("settings.notify.episodes.desc")} checked={n.episodes !== false} onChange={(v) => save({ episodes: v })} />
        </SectionCard>
      )}
    </div>
  )
}
