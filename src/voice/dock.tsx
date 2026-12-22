import { useEffect, useRef, useState } from "react"
import { Check, Keyboard, LoaderCircle, Mic, MicOff, Send, Settings, Sparkles, X } from "lucide-react"
import { Pill } from "@/components/gtv"
import { isSubmit } from "@/components/tv/keyboard"
import { TextInput } from "@/components/tv/text-input"
import { isTv, useMode } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { micSupported } from "@/lib/media/mic"
import { focusFirst, KEY, useRoute } from "@/lib/nav"
import { useApp } from "@/lib/store"
import { openSection } from "@/settings/open"
import { canAsk, closeAsk, openAsk, pressOrb, sendAsk, stopMic } from "./ask"
import { levels, useAsk, type AskState } from "./store"
import { AskView } from "./view"
import "./ask.css"
import { Leaves } from "@/components/tv/leaves"

/**
 * Ask Leen on screen (tv/crates/leen/src/voice/dock.rs): a glass dock at the bottom with a live orb, what was asked, the answer appearing as it
 * is spoken, what is being looked up, and a field to type in; the drawn results stand above it. A [data-modal], so the D-pad stays in it (Back: App.tsx);
 * without results the page beside it still takes the pointer. Rendered once, by App.
 */
export function AskLeen() {
  const open = useAsk((s) => s.open)
  // a profile, a layout or a page it does not belong to: it goes
  useApp((s) => `${s.settings.layout}${s.profileId}`)
  useRoute((s) => s.stack[0].name)
  const ok = canAsk()
  useEffect(() => { if (open && !ok) closeAsk() }, [open, ok])
  useEffect(() => {
    if (!open) return
    const away = () => { if (document.hidden) stopMic() } // never listening from a tab nobody sees
    document.addEventListener("visibilitychange", away)
    return () => document.removeEventListener("visibilitychange", away)
  }, [open])
  // the remote's blue key (the player keeps its own)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.keyCode !== KEY.blue || document.querySelector(".pl-root") || (!useAsk.getState().open && document.querySelector("[data-modal]"))) return
      e.preventDefault()
      if (useAsk.getState().open) pressOrb(); else openAsk()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])
  return open && ok ? <Dock /> : null
}

function Dock() {
  const t = useT()
  const mode = useMode()
  const { state, error, setup, mic, note, turn, view } = useAsk()
  const [q, setQ] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const send = () => { sendAsk(q); setQ("") }
  // a keyboard at hand: type at once. A phone keeps its keyboard down while the microphone is on, a TV opens it on OK
  useEffect(() => { if (mode === "desktop") field.current?.focus() }, [mode])
  useEffect(() => { if (isTv) requestAnimationFrame(focusFirst) }, [])
  // a phone's keyboard covers what is fixed to the bottom: the dock stands on it
  useEffect(() => {
    const v = window.visualViewport
    if (mode !== "mobile" || !v) return
    const lift = () => root.current?.style.setProperty("--kb", `${Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop))}px`)
    v.addEventListener("resize", lift); v.addEventListener("scroll", lift)
    return () => { v.removeEventListener("resize", lift); v.removeEventListener("scroll", lift) }
  }, [mode])
  // the remote lands on the first card or button of new results
  const lists = view?.map((b) => b.type).join()
  useEffect(() => { if (isTv && lists) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".ask-view [data-nav]")?.focus()) }, [lists])

  const reply = turn.reply.trim()
  const quiet = !turn.user.trim() && !reply && !turn.steps.length && state !== "failed"
  const steps = reply ? [] : turn.steps.slice(-3)
  const label = state === "listening" && !mic ? "ask.title" : `ask.state.${state}`
  return (
    <div ref={root} data-modal data-ask role="dialog" aria-label={t("ask.title")} data-covered={view ? "" : undefined} className="ask">
      <Leaves />
      {view && <div className="ask-view no-scrollbar"><div className="ask-view-in"><AskView blocks={view} /></div></div>}
      <section className="ask-dock sp-glass m-rise" data-state={state}>
        <Orb state={state} mic={mic} />
        <div className="ask-body">
          <div className="ask-head">
            <span className="ask-state" role="status">{t(label)}</span>
            {note && <span dir="auto" className="ask-note">{note}</span>}
            <button type="button" data-nav data-pill aria-label={t("common.close")} title={t("common.close")} onClick={closeAsk} className="sp-item sp-item-icon ms-auto"><X aria-hidden /></button>
          </div>
          {turn.user.trim() && <p dir="auto" className="ask-user">{turn.user}</p>}
          {state === "failed" && <p dir="auto" className="ask-error">{error}</p>}
          {reply && <Reply key={turn.before} text={reply} />}
          {steps.length > 0 && <ul className="ask-steps">{steps.map((s) => <li key={s.id}>{s.done ? <Check aria-hidden className="text-[var(--ask-ok)]" /> : <LoaderCircle aria-hidden className="animate-spin" />}<span dir="auto" className="truncate">{s.what}</span></li>)}</ul>}
          {quiet && <>
            <p className="ask-hello">{t(state === "connecting" ? "ask.wait" : mic ? "ask.hello.mic" : "ask.hello")}</p>
            <div data-nav-group className="ask-examples no-scrollbar">{["ask.eg.1", "ask.eg.2", "ask.eg.3"].map((k) => <button key={k} type="button" data-nav data-pill onClick={() => sendAsk(t(k))} className="ask-eg">{t(k)}</button>)}</div>
          </>}
          {setup
            ? <Pill data-autofocus="" variant="primary" className="self-start" onClick={() => { closeAsk(); openSection("assistant") }}><Settings />{t("ask.setup")}</Pill>
            : (
              <form data-nav-group className="ask-field" onKeyDownCapture={(e) => { if (mode === "desktop" && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeAsk() } }} onSubmit={(e) => { e.preventDefault(); send() }}>
                <TextInput ref={field} unstyled data-nav data-autofocus="" dir="auto" autoEdit={mode === "desktop"} enterKeyHint="send" maxLength={500} value={q} placeholder={t("ask.placeholder")} aria-label={t("ask.placeholder")}
                  onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (isSubmit(e)) { e.preventDefault(); send() } }} />
                <button type="submit" data-nav data-pill disabled={!q.trim()} aria-label={t("ask.send")} title={t("ask.send")} className="ask-send"><Send aria-hidden className="rtl-flip" /></button>
              </form>
            )}
        </div>
      </section>
    </div>
  )
}

/** The answer, word by word at about the pace it is spoken; the newest lines stay in view. */
function Reply({ text }: { text: string }) {
  const [n, setN] = useState(() => (useAsk.getState().turn.over ? text.length : 0)) // a chat that goes on starts with its last answer out
  const box = useRef<HTMLDivElement>(null)
  const len = useRef(text.length)
  len.current = text.length
  const motion = useApp((s) => s.settings.motion)
  const all = motion === "off" || n >= text.length
  useEffect(() => {
    if (all) return
    const id = window.setInterval(() => setN((x) => {
      const left = len.current - x
      return Math.min(len.current, x + Math.max(1, Math.round((useAsk.getState().state === "speaking" ? 16 + left * 0.5 : 60 + left * 2) * 0.08)))
    }), 80)
    return () => clearInterval(id)
  }, [all])
  const cut = all ? text.length : text.indexOf(" ", n) < 0 ? text.length : text.indexOf(" ", n) // whole words
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight }, [cut])
  return <div ref={box} className="ask-reply no-scrollbar" aria-live="polite"><p dir="auto">{text.slice(0, cut)}</p></div>
}

/** What it is doing, live: bars that follow the voice, else an icon. Pressing it interrupts the answer, or turns the microphone on or off. */
function Orb({ state, mic }: { state: AskState; mic: boolean }) {
  const t = useT()
  const ref = useRef<HTMLButtonElement>(null)
  const moving = state === "speaking" || (state === "listening" && mic)
  useEffect(() => {
    if (!moving) return
    let id = 0, shown = 0
    const draw = (ms: number) => {
      id = requestAnimationFrame(draw)
      const to = state === "speaking" ? 0.45 + 0.25 * Math.sin(ms / 170) : levels.in
      shown += (to - shown) * 0.25
      const bars = ref.current?.querySelectorAll<HTMLElement>("i")
      bars?.forEach((b, k) => { b.style.transform = `scaleY(${(0.18 + shown * (0.6 + 0.4 * Math.sin(ms / 110 + k * 1.7)) * (1 - 0.22 * Math.abs(k - 2))).toFixed(3)})` })
    }
    id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [moving, state])
  const can = state === "speaking" || micSupported()
  const label = t(state === "speaking" ? "ask.interrupt" : mic ? "ask.mic.off" : "ask.mic.on")
  const Icon = state === "connecting" ? LoaderCircle : state === "failed" ? MicOff : state === "thinking" ? Sparkles : can && !isTv ? Mic : Keyboard
  return (
    <button ref={ref} type="button" data-nav={can ? "" : undefined} disabled={!can} aria-label={label} title={can ? label : undefined} aria-pressed={mic} onClick={pressOrb} className="ask-orb">
      {moving ? <span aria-hidden className="ask-bars"><i /><i /><i /><i /><i /></span> : <Icon aria-hidden className={state === "connecting" ? "animate-spin" : undefined} />}
    </button>
  )
}
