import { useEffect, useRef, useState } from "react"
import { ChevronRight, Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { useT } from "@/lib/i18n"

/** Lite profile picker: the wordmark, a question, then the profiles as a plain list of rows (small avatar, name, lock); Add opens an inline form (Back closes it). */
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
  const valid = !!name.trim() && (!pin || pin.length === 4)

  return (
    <div className="lt-shell lt-who">
      <div className="lt-who-box">
        <LeenWordmark className="lt-word lt-who-word" />
        <h1 className="lt-title">{t("gtv.profiles.title")}</h1>
        <ul data-nav-group className="lt-list">
          {profiles.map((p, i) => (
            <li key={p.id}>
              <button type="button" data-nav data-pill data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="lt-row">
                <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-10 text-base" />
                <span dir="auto" className="lt-row-title flex-1">{p.name}</span>
                {p.pin && <Lock aria-label={t("lt.profiles.locked")} className="lt-flag" />}
                <ChevronRight aria-hidden className="lt-flag rtl-flip" />
              </button>
            </li>
          ))}
          {!adding && (
            <li>
              <button type="button" data-nav data-pill data-autofocus={profiles.length ? undefined : ""} onClick={() => setAdding(true)} className="lt-row">
                <span aria-hidden className="lt-add"><Plus /></span>
                <span className="lt-row-title flex-1">{t("gtv.profiles.add")}</span>
              </button>
            </li>
          )}
        </ul>
        {adding && (
          <form className="lt-form" onSubmit={(e) => { e.preventDefault(); if (valid) save() }}>
            <label className="flex flex-col gap-1.5"><span className="lt-kicker">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="lt-input" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="lt-kicker">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="lt-input" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="lt-actions">
              <button type="submit" data-nav data-pill data-primary disabled={!valid} className="lt-btn lt-btn-main">{t("gtv.profiles.save")}</button>
              <button type="button" data-nav data-pill onClick={() => setAdding(false)} className="lt-btn">{t("gtv.profiles.cancel")}</button>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
