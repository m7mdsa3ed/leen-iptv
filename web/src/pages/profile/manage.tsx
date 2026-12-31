import { useState } from "react"
import { UserRoundPen } from "lucide-react"
import { Pill } from "@/components/gtv"
import { askPin } from "@/components/tv/ui"
import { useT } from "@/lib/i18n"
import { useProfile } from "@/lib/store"
import { useBackStep } from "@/lib/nav"
import ProfileCard from "./profile"

/** A layout's Who's watching page: the button that opens the edit card of the profile last used here, behind its PIN. */
export default function ManageProfile() {
  const t = useT()
  const me = useProfile()
  const [open, setOpen] = useState(false)
  useBackStep(open, () => setOpen(false))
  if (!me) return null
  const show = async () => { if (!me.pin || (await askPin(me.pin))) setOpen(true) }
  return (
    <div className="mx-auto mt-4 flex w-full max-w-[52rem] flex-col items-center gap-4">
      <Pill aria-expanded={open} onClick={() => (open ? setOpen(false) : void show())}><UserRoundPen /><bdi>{t(open ? "common.close" : "pages.profiles.manage", { name: me.name })}</bdi></Pill>
      {open && <div className="w-full text-start"><ProfileCard close={() => setOpen(false)} /></div>}
    </div>
  )
}
