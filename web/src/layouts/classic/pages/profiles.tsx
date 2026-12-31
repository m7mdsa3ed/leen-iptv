import { useEffect, useRef, useState } from "react"
import { ChevronRight, Lock, Plus } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenMark, LeenWordmark, Pill } from "@/components/gtv"
import ManageProfile from "@/pages/profile/manage"
import { Clock, askPin } from "@/components/tv/ui"
import { useApp } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import { fmt, useT } from "@/lib/i18n"

/** Classic profiles: a split screen. The start panel (solid, the rail's colour) carries the brand, the question and the clock;
 *  the other side is a vertical roster of profile rows (avatar, name, PIN lock, chevron) with Add profile / the new-profile form at its end. */
export default function Profiles() {
  const t = useT()
  const { profiles, sources, setProfile, addProfile } = useApp()
  const reset = useRoute((s) => s.reset)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [icon, setIcon] = useState<string>()
  useBackStep(adding, () => setAdding(false)) // Back closes the new-profile form, not the exit prompt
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
    <div className="cl-shell cl-who">
      <div className="cl-who-side">
        <div className="flex items-center gap-3"><LeenMark className="size-10" /><LeenWordmark className="h-6 text-foreground" /></div>
        <div>
          <div className="cl-kicker">{fmt.plural("gtv.profiles.count", profiles.length)}</div>
          <h1 className="cl-display cl-who-title">{t("gtv.profiles.title")}</h1>
        </div>
        <div className="cl-who-clock" aria-hidden><Clock /></div>
      </div>
      <div className="cl-who-list no-scrollbar">
        <div data-nav-group className="flex w-full max-w-[34rem] flex-col gap-2">
          {profiles.map((p, i) => (
            <button key={p.id} data-nav data-pill data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="cl-who-row">
              <span className="relative shrink-0">
                <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-14 text-2xl md:size-16" />
                {p.pin && <span className="absolute -bottom-1 -end-1 grid size-6 place-items-center rounded-full bg-foreground text-background"><Lock className="size-3.5" /></span>}
              </span>
              <span dir="auto" className="min-w-0 flex-1 truncate text-start text-xl font-semibold">{p.name}</span>
              <ChevronRight aria-hidden className="rtl-flip size-5 shrink-0 opacity-50" />
            </button>
          ))}
          {!adding ? (
            <button data-nav data-pill onClick={() => setAdding(true)} className="cl-who-row cl-who-add">
              <span className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-dashed border-[var(--fg-30)] md:size-16"><Plus className="size-6" /></span>
              <span className="flex-1 text-start text-xl font-medium">{t("gtv.profiles.add")}</span>
            </button>
          ) : (
            <div className="cl-card mt-2 flex flex-col gap-3 p-5">
              <TextInput ref={nameRef} data-nav className="cl-field h-12 text-base md:text-lg" dir="auto" placeholder={t("gtv.profiles.name")} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              <TextInput data-nav className="cl-field h-12 text-base md:text-lg" dir="ltr" placeholder={t("gtv.profiles.pin")} type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
              <IconPicker value={icon} onChange={setIcon} />
              <div data-nav-group className="flex gap-2 pt-1">
                <Pill variant="primary" disabled={!name.trim() || (pin.length > 0 && pin.length !== 4)} onClick={save}>{t("gtv.profiles.save")}</Pill>
                <Pill variant="ghost" onClick={() => setAdding(false)}>{t("gtv.profiles.cancel")}</Pill>
              </div>
            </div>
          )}
          {!adding && <ManageProfile />}
        </div>
      </div>
    </div>
  )
}
