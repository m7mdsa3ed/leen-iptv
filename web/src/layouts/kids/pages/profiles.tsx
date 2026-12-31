import { useEffect, useRef, useState } from "react"
import { Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { askPin, Clock } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { useT } from "@/lib/i18n"
import { Gate, useGrownUp } from "../gate"
import { TONES, useNoPalette } from "../parts"

/**
 * Kids "Who's watching?": big round portraits on bright tiles. Switching AWAY from a profile that is already in use is for grown-ups
 * (its PIN, else the times-table question); at start-up (nobody picked yet) the picker shows at once. A profile with a PIN still asks for it.
 * Adding a profile always passes the grown-up gate first.
 */
export default function Profiles() {
  const t = useT()
  const { profiles, sources, profileId, setProfile, addProfile } = useApp()
  const reset = useRoute((s) => s.reset)
  useNoPalette()
  const gate = useGrownUp(!!profileId)
  const addGate = useGrownUp()
  const [asking, setAsking] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [icon, setIcon] = useState<string>()
  useBackStep(adding || asking, () => { setAdding(false); setAsking(false) })
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (adding) nameRef.current?.focus({ preventScroll: true }) }, [adding])
  const leave = () => { if (!useRoute.getState().back()) reset(startPage()) }

  if (!gate.ok) return (
    <div className="kd-shell kd-who">
      <div className="kd-who-main"><Gate onPass={gate.pass} onCancel={leave} /></div>
    </div>
  )

  const pick = async (id: string) => {
    const p = profiles.find((x) => x.id === id)!
    if (p.pin && !(await askPin(p.pin))) return
    setProfile(id)
    reset(sources.length ? startPage() : "sources")
  }
  const startAdd = () => (addGate.ok ? setAdding(true) : setAsking(true))
  const save = () => { addProfile(name.trim(), pin.length === 4 ? pin : undefined, icon); setAdding(false); setName(""); setPin(""); setIcon(undefined) }

  return (
    <div className="kd-shell kd-who">
      <div className="kd-who-top"><LeenWordmark className="h-8 text-foreground" /><span className="kd-clock"><Clock /></span></div>
      <div className="kd-who-main">
        {asking ? <Gate onPass={() => { addGate.pass(); setAsking(false); setAdding(true) }} onCancel={() => setAsking(false)} /> : (<>
          <h1 className="kd-title m-rise">{t("kd.profiles.title")}</h1>
          <div data-nav-group data-nav-wrap className="kd-who-row no-scrollbar">
            {profiles.map((p, i) => (
              <button key={p.id} type="button" data-nav data-card data-tone={TONES[i % TONES.length]} data-autofocus={(profileId ? p.id === profileId : i === 0) ? "" : undefined} onClick={() => pick(p.id)} className="kd-who-card">
                <span data-tilewrap className="kd-who-face">
                  <span data-tile className="block overflow-hidden rounded-[inherit]"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="kd-who-avatar" /></span>
                  {p.pin && <span className="kd-who-lock"><Lock aria-label={t("kd.profiles.hasPin")} /></span>}
                  <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
                </span>
                <span dir="auto" className="kd-who-name">{p.name}</span>
              </button>
            ))}
            {!adding && (
              <button type="button" data-nav data-card onClick={startAdd} className="kd-who-card">
                <span data-tilewrap className="kd-who-face">
                  <span data-tile className="kd-who-avatar kd-who-add"><Plus /></span>
                  <span data-ring aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" />
                </span>
                <span className="kd-who-name">{t("kd.profiles.add")}</span>
              </button>
            )}
          </div>
          {adding && (
            <form className="kd-who-form m-rise" onSubmit={(e) => { e.preventDefault(); if (name.trim() && (!pin || pin.length === 4)) save() }}>
              <label className="flex flex-col gap-1.5"><span className="kd-label">{t("gtv.profiles.name")}</span>
                <TextInput ref={nameRef} data-nav className="kd-input" dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="flex flex-col gap-1.5"><span className="kd-label">{t("gtv.profiles.pin")}</span>
                <TextInput data-nav className="kd-input" dir="ltr" type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
              <IconPicker value={icon} onChange={setIcon} />
              <div data-nav-group className="flex flex-wrap gap-3 pt-1">
                <Pill variant="primary" type="submit" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} className="kd-big">{t("gtv.profiles.save")}</Pill>
                <Pill variant="ghost" onClick={() => setAdding(false)} className="kd-big">{t("gtv.profiles.cancel")}</Pill>
              </div>
            </form>
          )}
          {!adding && <ManageProfile />}
        </>)}
      </div>
    </div>
  )
}
