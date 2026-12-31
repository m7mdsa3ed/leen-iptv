import { useEffect, useRef, useState } from "react"
import { Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin } from "@/components/tv/ui"
import { Clock } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { useT } from "@/lib/i18n"

/**
 * Spotlight profile picker: a lit stage. Profiles stand in one row of large rounded-square portraits; the focused one rises and its name brightens
 * (spotlight.css "Profiles"). Adding a profile opens an inline card under the row (Back closes it). Same store actions as every layout.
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
    <div className="sp-shell sp-who">
      <div className="sp-who-top"><LeenWordmark className="h-8 text-foreground" /><span className="sp-clock"><Clock /></span></div>
      <div className="sp-who-main">
        <span className="sp-eyebrow m-rise">{t("sp.profiles.kicker")}</span>
        <h1 className="sp-title m-rise">{t("gtv.profiles.title")}</h1>
        <div data-nav-group data-nav-wrap className="sp-who-row no-scrollbar">
          {profiles.map((p, i) => (
            <button key={p.id} type="button" data-nav data-card data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="sp-who-card">
              <span data-tilewrap className="relative block rounded-[1.75rem]">
                <span data-tile className="block overflow-hidden rounded-[inherit]"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="sp-who-avatar" /></span>
                {p.pin && <span className="absolute bottom-2 end-2 grid size-8 place-items-center rounded-full bg-black/70 text-white"><Lock className="size-4" /></span>}
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span dir="auto" className="sp-who-name">{p.name}</span>
            </button>
          ))}
          {!adding && (
            <button type="button" data-nav data-card onClick={() => setAdding(true)} className="sp-who-card">
              <span data-tilewrap className="relative block rounded-[1.75rem]">
                <span data-tile className="sp-who-avatar sp-who-add"><Plus /></span>
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span className="sp-who-name">{t("gtv.profiles.add")}</span>
            </button>
          )}
        </div>
        {adding && (
          <form className="sp-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (name.trim() && (!pin || pin.length === 4)) save() }}>
            <label className="flex flex-col gap-1.5"><span className="text-sm text-muted-foreground">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="h-12 rounded-xl text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="text-sm text-muted-foreground">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="h-12 rounded-xl text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="flex gap-3 pt-1">
              <Pill variant="primary" type="submit" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} className="sp-play">{t("gtv.profiles.save")}</Pill>
              <Pill variant="ghost" onClick={() => setAdding(false)}>{t("gtv.profiles.cancel")}</Pill>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
