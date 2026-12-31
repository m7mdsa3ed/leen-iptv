import { useEffect, useRef, useState } from "react"
import { Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin, Clock } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import { Led } from "../parts"

/**
 * Channel profile picker: the box's power-on screen. The LED clock and a "who's watching" prompt, then the profiles as numbered
 * console keys (P01, P02...) in one row; adding a profile opens an inline form under it (Back closes it). Same store actions as every layout.
 */
export default function Profiles() {
  const t = useT()
  const { profiles, sources, setProfile, addProfile } = useApp()
  const reset = useRoute((s) => s.reset)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [icon, setIcon] = useState<string>()
  useBackStep(adding, () => setAdding(false))
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (adding) nameRef.current?.focus({ preventScroll: true }) }, [adding])

  const pick = async (id: string) => {
    const p = profiles.find((x) => x.id === id)!
    if (p.pin && !(await askPin(p.pin))) return
    setProfile(id)
    reset(sources.length ? startPage() : "sources")
  }
  const save = () => { addProfile(name.trim(), pin.length === 4 ? pin : undefined, icon); setAdding(false); setName(""); setPin(""); setIcon(undefined) }

  return (
    <div className="ch-shell ch-who">
      <div className="ch-who-top"><LeenWordmark className="h-7 text-foreground" /><span className="ch-led ch-who-clock"><Clock /></span></div>
      <div className="ch-who-main">
        <span className="ch-eyebrow m-rise">{t("ch.profiles.kicker")}</span>
        <h1 className="ch-who-title m-rise">{t("gtv.profiles.title")}</h1>
        <div data-nav-group data-nav-wrap className="ch-who-row no-scrollbar">
          {profiles.map((p, i) => (
            <button key={p.id} type="button" data-nav data-pill data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="ch-who-key">
              <span className="ch-who-led"><Led n={i + 1} className="ch-led-sm" />{p.pin && <Lock aria-label={t("ch.profiles.locked")} className="size-4" />}</span>
              <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="ch-who-avatar" />
              <span dir="auto" className="ch-who-name">{p.name}</span>
            </button>
          ))}
          {!adding && (
            <button type="button" data-nav data-pill onClick={() => setAdding(true)} className="ch-who-key ch-who-add">
              <span className="ch-who-led"><span dir="ltr" className="ch-led ch-led-sm">{fmt.digits("+")}</span></span>
              <span className="ch-who-avatar grid place-items-center"><Plus aria-hidden /></span>
              <span className="ch-who-name">{t("gtv.profiles.add")}</span>
            </button>
          )}
        </div>
        {adding && (
          <form className="ch-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (name.trim() && (!pin || pin.length === 4)) save() }}>
            <label className="flex flex-col gap-1.5"><span className="ch-label">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="h-12 rounded-md text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="ch-label">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="h-12 rounded-md text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="flex gap-3 pt-1">
              <Pill variant="primary" type="submit" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} className="ch-go">{t("gtv.profiles.save")}</Pill>
              <Pill variant="ghost" onClick={() => setAdding(false)}>{t("gtv.profiles.cancel")}</Pill>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
