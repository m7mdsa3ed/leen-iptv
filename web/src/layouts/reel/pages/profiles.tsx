import { useEffect, useRef, useState } from "react"
import { Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin, Clock } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/**
 * Reel profile picker: a strip of film. Each profile is a frame (portrait, sprocket holes above and below); the focused one is lit and its
 * number + name sit under it. Adding a profile opens a frame-shaped card under the strip (Back closes it). Same store actions as every layout.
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
  const n = (k: number) => fmt.digits(String(k + 1).padStart(2, "0"))

  return (
    <div className="rl-shell rl-who">
      <div className="rl-who-top"><LeenWordmark className="h-7 text-foreground" /><span className="rl-clock"><Clock /></span></div>
      <div className="rl-who-main">
        <span className="rl-label m-rise">{t("rl.profiles.kicker")}</span>
        <h1 className="rl-title m-rise">{t("gtv.profiles.title")}</h1>
        <div data-nav-group data-nav-wrap className="rl-strip no-scrollbar">
          {profiles.map((p, i) => (
            <button key={p.id} type="button" data-nav data-card data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="rl-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className="rl-who-frame"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="rl-who-avatar" /></span>
                {p.pin && <span className="absolute bottom-3 end-3 grid size-8 place-items-center rounded-full bg-black/70 text-white"><Lock aria-label={t("rl.profiles.locked")} className="size-4" /></span>}
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span className="rl-who-cap"><span aria-hidden dir="ltr" className="rl-tab-n">{n(i)}</span><span dir="auto" className="truncate">{p.name}</span></span>
            </button>
          ))}
          {!adding && (
            <button type="button" data-nav data-card onClick={() => setAdding(true)} className="rl-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className={cn("rl-who-frame", "rl-who-add")}><Plus aria-hidden /></span>
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span className="rl-who-cap"><span aria-hidden dir="ltr" className="rl-tab-n">{n(profiles.length)}</span>{t("gtv.profiles.add")}</span>
            </button>
          )}
        </div>
        {adding && (
          <form className="rl-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (name.trim() && (!pin || pin.length === 4)) save() }}>
            <label className="flex flex-col gap-1.5"><span className="rl-label">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="h-12 rounded-lg text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="rl-label">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="h-12 rounded-lg text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="flex gap-3 pt-1">
              <Pill variant="primary" type="submit" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} className="rl-play">{t("gtv.profiles.save")}</Pill>
              <Pill variant="ghost" onClick={() => setAdding(false)}>{t("gtv.profiles.cancel")}</Pill>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
