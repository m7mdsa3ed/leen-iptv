import { useState } from "react"
import { Lock, Plus, UserRoundPen } from "lucide-react"
import { TextInput } from "@/components/tv/text-input"
import { Avatar, IconPicker, LeenWordmark, Pill } from "@/components/gtv"
import { askPin } from "@/components/tv/ui"
import { useT } from "@/lib/i18n"
import { useApp, useProfile } from "@/lib/store"
import { startPage, useBackStep, useRoute } from "@/lib/nav"
import HistoryCard from "./profile/history"
import ProfileCard from "./profile/profile"

export default function Profiles() {
  const { profiles, sources, setProfile, addProfile } = useApp()
  const t = useT()
  const reset = useRoute((s) => s.reset)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [icon, setIcon] = useState<string>()

  // the profile last used on this device: its photo, PIN and history (each in its own card below)
  const me = useProfile()
  const [manage, setManage] = useState(false)
  useBackStep(manage, () => setManage(false))
  const openManage = async () => { if (!me?.pin || (await askPin(me.pin))) setManage(true) }

  const pick = async (id: string) => {
    const p = profiles.find((x) => x.id === id)!
    if (p.pin && !(await askPin(p.pin))) return
    setProfile(id)
    reset(sources.length ? startPage() : "sources")
  }

  return (
    <div className="flex h-full flex-col items-center gap-8 overflow-y-auto bg-background p-4 pt-[max(1rem,var(--safe-t))] pb-[max(1rem,var(--safe-b))] md:gap-12 md:[justify-content:safe_center]">
      <LeenWordmark className="h-12 text-foreground" />
      <h1 className="text-3xl font-medium tracking-tight md:text-5xl">{t("pages.profiles.who")}</h1>
      <div className="flex flex-wrap justify-center gap-4 md:gap-8">
        {profiles.map((p, i) => (
          <button key={p.id} data-nav data-card data-autofocus={i === 0 ? "" : undefined} onClick={() => pick(p.id)} className="flex flex-col items-center gap-4 rounded-2xl p-4">
            <div data-tile className="relative rounded-full">
              <Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-24 text-4xl md:size-36 md:text-6xl" />
              {p.pin && <span className="absolute bottom-1 end-1 grid size-8 place-items-center rounded-full bg-black/70 text-white"><Lock className="size-4" /></span>}
            </div>
            <span dir="auto" className="text-lg md:text-2xl">{p.name}</span>
          </button>
        ))}
        {!adding && (
          <button data-nav onClick={() => setAdding(true)} className="flex flex-col items-center gap-4 rounded-2xl p-4 text-muted-foreground">
            <div className="grid size-24 place-items-center rounded-full bg-surface-2 md:size-36"><Plus className="size-12" /></div>
            <span className="text-lg md:text-2xl">{t("pages.profiles.add")}</span>
          </button>
        )}
      </div>
      {me && !adding && (
        <Pill aria-expanded={manage} onClick={() => (manage ? setManage(false) : void openManage())}><UserRoundPen /><bdi>{t(manage ? "common.close" : "pages.profiles.manage", { name: me.name })}</bdi></Pill>
      )}
      {me && manage && !adding && <div className="flex w-full max-w-[52rem] flex-col gap-4"><ProfileCard close={() => setManage(false)} /><HistoryCard /></div>}
      {adding && (
        <div className="flex w-full max-w-[34rem] flex-col gap-3 rounded-[28px] bg-surface p-6">
          <TextInput data-nav dir="auto" className="h-12 rounded-2xl text-base md:h-14 md:text-xl" placeholder={t("pages.profiles.name")} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          <TextInput data-nav dir="ltr" className="h-12 rounded-2xl text-base md:h-14 md:text-xl" placeholder={t("pages.profiles.pin")} type="password" autoComplete="off" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          <IconPicker value={icon} onChange={setIcon} />
          <div className="flex gap-3 pt-1">
            <Pill variant="primary" disabled={!name.trim()} onClick={() => { addProfile(name.trim(), pin.length === 4 ? pin : undefined, icon); setAdding(false); setName(""); setPin(""); setIcon(undefined) }}>{t("common.save")}</Pill>
            <Pill variant="ghost" onClick={() => setAdding(false)}>{t("common.cancel")}</Pill>
          </div>
        </div>
      )}
    </div>
  )
}
