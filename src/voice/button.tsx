import { History, Mic, Plus } from "lucide-react"
import { openMenu } from "@/components/tv/card-menu"
import { useT, t as tn } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { openAsk } from "./ask"
import { myChats } from "./chats"
import { chatTitle } from "./chats-pure"

/** What holding Ask Leen offers (tv/crates/leen/src/screens/menu.rs): a new chat, on with the last one, all of them. */
function askMenu(el: Element) {
  const last = myChats()[0]
  openMenu({
    title: tn("ask.title"), at: el.getBoundingClientRect(), acts: [
      { label: tn("ask.new"), icon: <Plus />, run: () => openAsk() },
      ...(last ? [
        { label: tn("ask.continue", { q: chatTitle(last) || tn("ask.chats.untitled") }), icon: <Mic />, run: () => openAsk(last.id) },
        { label: tn("ask.all"), icon: <History />, run: () => useRoute.getState().go("chats") },
      ] : []),
    ],
  })
}

/** The bar's Ask Leen: OK or a tap starts a new chat, holding it (or a right click) opens the menu above. */
export function AskButton({ mobile }: { mobile: boolean }) {
  const t = useT()
  return (
    <button type="button" data-nav data-pill data-hold="" aria-label={t("ask.title")} title={t("ask.title")} onClick={() => openAsk()} onContextMenu={(e) => { e.preventDefault(); askMenu(e.currentTarget) }} className={mobile ? "sp-item sp-item-icon" : "sp-item sp-ask"}>
      <Mic aria-hidden />{!mobile && <span>{t("ask.title")}</span>}
    </button>
  )
}
