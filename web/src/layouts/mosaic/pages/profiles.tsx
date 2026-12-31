import { useEffect, useRef, useState } from "react"
import { Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin, Clock } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"

/**
 * Mosaic profile picker: a contact sheet. Square portraits on a hairline grid, each captioned with a mono index and the name; the add tile
 * closes the grid. Adding opens an inline form under it (Back closes it). Same store actions as every layout.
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
  const idx = (i: number) => fmt.digits(String(i + 1).padStart(2, "0"))

  return (
    <div className="mo-shell mo-who">
      <div className="mo-who-top"><LeenWordmark className="h-6" /><span className="mo-clock"><Clock /></span></div>
      <div className="mo-who-main">
        <span className="mo-label m-rise">{t("mo.profiles.kicker")}</span>
        <h1 className="mo-title m-rise">{t("gtv.profiles.title")}</h1>
        <div data-nav-group data-nav-wrap className="mo-who-grid">
          {profiles.map((p, i) => (
            <button key={p.id} type="button" data-nav data-card data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="mo-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className="block overflow-hidden"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="mo-who-avatar" /></span>
                {p.pin && <span className="mo-who-lock"><Lock className="size-4" /><span className="sr-only">PIN</span></span>}
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0" />
              </span>
              <span className="mo-cap"><span aria-hidden className="mo-mono mo-muted">{idx(i)}</span> <span dir="auto">{p.name}</span></span>
            </button>
          ))}
          {!adding && (
            <button type="button" data-nav data-card onClick={() => setAdding(true)} className="mo-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className="mo-who-avatar mo-who-add"><Plus aria-hidden /></span>
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0" />
              </span>
              <span className="mo-cap"><span aria-hidden className="mo-mono mo-muted">+</span> {t("gtv.profiles.add")}</span>
            </button>
          )}
        </div>
        {adding && (
          <form className="mo-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (name.trim() && (!pin || pin.length === 4)) save() }}>
            <label className="flex flex-col gap-1.5"><span className="mo-label">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="mo-input" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="mo-label">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="mo-input" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="flex gap-2 pt-1">
              <Pill variant="primary" type="submit" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} className="mo-btn">{t("gtv.profiles.save")}</Pill>
              <Pill variant="ghost" onClick={() => setAdding(false)} className="mo-btn">{t("gtv.profiles.cancel")}</Pill>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
