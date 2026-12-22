import { useRef, useState } from "react"
import { ArrowLeft, Film, Mic, Trash2 } from "lucide-react"
import { Pill } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { isTv, useMode } from "@/lib/device"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { useBackStep } from "@/lib/nav"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"
import { ConfirmButton } from "@/settings/controls"
import { openAsk } from "@/voice/ask"
import { clearChats, removeChat, useChats } from "@/voice/chats"
import { chatTitle, type Chat } from "@/voice/chats-pure"

const name = (c: Chat) => chatTitle(c) || tn("ask.chats.untitled")
const when = (at: number) => { const d = new Date(at), today = d.toDateString() === new Date().toDateString(); return today ? fmt.time(d) : fmt.date(d, { day: "numeric", month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }) }

/** The saved conversations with Leen (tv/crates/leen/src/screens/chats.rs): the list, and the picked one beside it (phones: over it). With the remote, moving
 *  through the list shows each chat and OK goes on with it. */
export default function ChatsPage() {
  const t = useT()
  const mobile = useMode() === "mobile"
  const profile = useApp((s) => s.profileId ?? "")
  const all = useChats((s) => s.list), ready = useChats((s) => s.ready), problem = useChats((s) => s.problem)
  const list = all.filter((c) => c.profile === profile)
  const [pick, setPick] = useState("")
  const picked = list.find((c) => c.id === pick)
  const cur = picked ?? (mobile ? undefined : list[0])
  useBackStep(mobile && !!picked, () => setPick(""))
  const rows = useRef<HTMLDivElement>(null)
  const drop = (c: Chat) => {
    const i = list.indexOf(c), next = list[i + 1] ?? list[i - 1]
    removeChat(c.id)
    setPick(mobile ? "" : next?.id ?? "")
    if (isTv && next) requestAnimationFrame(() => rows.current?.querySelector<HTMLElement>(`[data-chat="${next.id}"]`)?.focus())
  }
  return (
    <Shell page="chats" title={t("ask.chats.title")} sub>
      <div className="ask-chats">
        <div className="sp-page-head">
          <h2 className="sp-page-title">{t("ask.chats.title")}</h2>
          {list.length > 0 && <span className="text-muted-foreground">{fmt.plural("ask.chats.count", list.length)}</span>}
          {list.length > 0 && <ConfirmButton className="ms-auto" confirmLabel={t("ask.chats.clearSure")} onConfirm={clearChats}>{t("ask.chats.clear")}</ConfirmButton>}
        </div>
        {!list.length ? ready && (
          <div className="flex flex-col items-start gap-3 py-8">
            <p className="text-2xl font-semibold">{t("ask.chats.none")}</p>
            <p className="text-muted-foreground">{t(problem ? "ask.chats.problem" : "ask.chats.none.desc")}</p>
            <Pill data-autofocus="" variant="primary" className="mt-3" onClick={() => openAsk()}><Mic />{t("ask.title")}</Pill>
          </div>
        ) : (
          <div className="ask-chats-in">
            {!(mobile && picked) && (
              <div ref={rows} data-nav-group="memory" className="ask-chats-list no-scrollbar">
                {list.map((c, n) => (
                  <button key={c.id} type="button" data-nav data-pill data-chat={c.id} data-autofocus={n === 0 ? "" : undefined} aria-current={c === cur ? "true" : undefined}
                    onFocus={() => isTv && setPick(c.id)} onClick={() => (isTv ? openAsk(c.id) : setPick(c.id))} className="ask-chats-row">
                    <span dir="auto" className="block truncate font-medium">{name(c)}</span>
                    <span className="block text-sm opacity-65">{when(c.at)}{"  ·  "}{fmt.plural("ask.chats.questions", c.turns.length)}</span>
                  </button>
                ))}
              </div>
            )}
            {cur && (
              <section className={cn("ask-panel ask-chat", mobile && "m-rise")} aria-label={name(cur)}>
                <header>
                  {mobile && <button type="button" data-nav data-pill aria-label={t("common.back")} onClick={() => setPick("")} className="sp-item sp-item-icon"><ArrowLeft aria-hidden className="rtl-flip" /></button>}
                  <h3 dir="auto" className="min-w-0 flex-1 truncate text-xl font-semibold">{name(cur)}</h3>
                  <div data-nav-group className="flex gap-2">
                    <Pill variant="primary" onClick={() => openAsk(cur.id)}><Mic />{t("ask.chats.go")}</Pill>
                    <Pill aria-label={t("common.delete")} onClick={() => drop(cur)}><Trash2 />{!mobile && t("common.delete")}</Pill>
                  </div>
                </header>
                <div key={cur.id} ref={(el) => { if (el) el.scrollTop = el.scrollHeight }} className="ask-chat-in no-scrollbar">
                  {cur.turns.map((x, n) => (
                    <div key={n} className="space-y-2">
                      {x.user && <p dir="auto" className="font-medium text-muted-foreground">{x.user}</p>}
                      {x.reply && <p dir="auto" className="leading-relaxed">{x.reply}</p>}
                      {x.shown.length > 0 && <p dir="auto" className="flex items-center gap-2 text-sm text-muted-foreground"><Film aria-label={t("ask.chats.shown", { names: "" })} className="size-4 shrink-0 text-accent-blue" /><span className="truncate">{x.shown.join(", ")}</span></p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </Shell>
  )
}
