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
 * Cinema profile picker (cinema.css "Profiles"): the cast list of the house. A marquee head (wordmark, clock), a gold kicker and a serif
 * "Who's watching?", then one row of tall portrait frames, each with a numbered caption like a programme's cast list; the focused one lifts.
 * Adding a profile opens an inline card under the row (Back closes it). Same store actions as every layout.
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
  const valid = !!name.trim() && (!pin || pin.length === 4)

  return (
    <div className="cn-shell cn-who">
      <div className="cn-who-top"><LeenWordmark className="h-8 text-foreground" /><span className="cn-clock"><Clock /></span></div>
      <div className="cn-who-main">
        <span className="cn-kicker m-rise">{t("cn.profiles.kicker")}</span>
        <h1 className="cn-who-title m-rise">{t("gtv.profiles.title")}</h1>
        <div data-nav-group data-nav-wrap className="cn-who-row no-scrollbar">
          {profiles.map((p, i) => (
            <button key={p.id} type="button" data-nav data-card data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="cn-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className="block overflow-hidden rounded-[inherit]"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="cn-who-avatar" /></span>
                {p.pin && <span className="absolute bottom-2 end-2 grid size-8 place-items-center rounded-full bg-black/70 text-white"><Lock aria-label={t("cn.profiles.locked")} className="size-4" /></span>}
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span className="cn-who-cap"><span aria-hidden className="cn-who-n">{fmt.digits(String(i + 1).padStart(2, "0"))}</span><span dir="auto" className="cn-who-name">{p.name}</span></span>
            </button>
          ))}
          {!adding && (
            <button type="button" data-nav data-card onClick={() => setAdding(true)} className="cn-who-card">
              <span data-tilewrap className="relative block">
                <span data-tile className="cn-who-avatar cn-who-add"><Plus aria-hidden /></span>
                <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
              </span>
              <span className="cn-who-cap"><span className="cn-who-name">{t("gtv.profiles.add")}</span></span>
            </button>
          )}
        </div>
        {adding && (
          <form className="cn-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (valid) save() }}>
            <h2 className="cn-reel-t">{t("cn.profiles.new")}</h2>
            <label className="flex flex-col gap-1.5"><span className="cn-label !text-muted-foreground">{t("gtv.profiles.name")}</span>
              <TextInput ref={nameRef} data-nav className="h-12 text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className="cn-label !text-muted-foreground">{t("gtv.profiles.pin")}</span>
              <TextInput data-nav className="h-12 text-base md:text-lg [html[data-mode=mobile]_&]:text-[16px]" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            {pin.length > 0 && pin.length !== 4 && <p role="status" className="text-sm text-muted-foreground">{t("cn.profiles.pinHint")}</p>}
            <IconPicker value={icon} onChange={setIcon} />
            <div data-nav-group className="flex gap-3 pt-1">
              <Pill variant="primary" type="submit" disabled={!valid} className="cn-cta">{t("gtv.profiles.save")}</Pill>
              <Pill variant="ghost" onClick={() => setAdding(false)} className="cn-cta cn-cta-ghost">{t("gtv.profiles.cancel")}</Pill>
            </div>
          </form>
        )}
        {!adding && <ManageProfile />}
      </div>
    </div>
  )
}
