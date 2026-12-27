import { useEffect, useRef, useState } from "react"
import { Delete, KeyRound, Lock } from "lucide-react"
import { Pill } from "@/components/gtv"
import { askPin } from "@/components/tv/ui"
import { useProfile } from "@/lib/store"
import { fmt, useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { checkQuiz, makeQuiz } from "./safe"

/** A passed gate holds for a minute in this session, so Settings > Switch profile does not ask again at once. Never stored. */
const GRANT_MS = 60_000
let grantUntil = 0
const granted = () => Date.now() < grantUntil

/** Grown-up gate state for one page: ok = may show the grown-up page, pass() = the gate was answered. */
export function useGrownUp(needed = true) {
  const [ok, setOk] = useState(() => !needed || granted())
  return { ok: ok || !needed, pass: () => { grantUntil = Date.now() + GRANT_MS; setOk(true) } }
}

/**
 * Grown-ups only. A profile with a PIN asks for it (the shared PIN pad); without one, a times-table question on a big number pad
 * (digit keys work too). Cancel = onCancel (the page goes back). Wrong answers get a new question.
 */
export function Gate({ onPass, onCancel }: { onPass: () => void; onCancel: () => void }) {
  const t = useT()
  const pin = useProfile()?.pin
  const [q, setQ] = useState(() => makeQuiz())
  const [v, setV] = useState("")
  const [bad, setBad] = useState(false)
  const asked = useRef(false)
  const ask = () => { if (pin) void askPin(pin).then((good) => good && onPass()) }
  useEffect(() => { if (pin && !asked.current) { asked.current = true; ask() } }, [pin]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (s = v) => {
    if (!s) return
    if (checkQuiz(q, s)) return onPass()
    setBad(true); setV(""); setQ(makeQuiz())
  }
  const press = (d: string) => { setBad(false); setV((x) => (x + d).slice(0, 3)) }
  useEffect(() => {
    if (pin) return
    const k = (e: KeyboardEvent) => {
      if (document.querySelector("[data-modal]")) return
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === "Backspace") setV((x) => x.slice(0, -1))
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  })

  if (pin) return (
    <div className="kd-gate m-pop">
      <span aria-hidden className="kd-gate-ico"><Lock /></span>
      <h2 className="kd-gate-title">{t("kd.gate.title")}</h2>
      <p className="kd-gate-text">{t("kd.gate.pinText")}</p>
      <div data-nav-group className="kd-gate-actions">
        <Pill variant="primary" data-autofocus="" onClick={ask} className="kd-big"><KeyRound />{t("kd.gate.typePin")}</Pill>
        <Pill variant="ghost" onClick={onCancel} className="kd-big">{t("kd.gate.cancel")}</Pill>
      </div>
    </div>
  )

  const sum = t("kd.gate.sum", { a: fmt.digits(q.a), b: fmt.digits(q.b) })
  return (
    <div className="kd-gate m-pop">
      <span aria-hidden className="kd-gate-ico"><Lock /></span>
      <h2 className="kd-gate-title">{t("kd.gate.title")}</h2>
      <p className="kd-gate-text">{t("kd.gate.quizText")}</p>
      <p dir="ltr" className="kd-gate-sum" aria-label={sum}>
        <span aria-hidden>{fmt.digits(q.a)} × {fmt.digits(q.b)} =</span>
        <output aria-live="polite" className={cn("kd-gate-answer", bad && "kd-bad")}>{v ? fmt.digits(v) : "?"}</output>
      </p>
      <p role="alert" className="kd-gate-msg">{bad ? t("kd.gate.wrong") : " "}</p>
      <div dir="ltr" data-nav-group className="kd-pad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d, i) => <Pill key={d} data-autofocus={i === 0 ? "" : undefined} onClick={() => press(d)} className="kd-key">{fmt.digits(d)}</Pill>)}
        <Pill variant="ghost" aria-label={t("common.del")} onClick={() => setV((x) => x.slice(0, -1))} className="kd-key"><Delete /></Pill>
        <Pill onClick={() => press("0")} className="kd-key">{fmt.digits("0")}</Pill>
        <Pill variant="primary" disabled={!v} onClick={() => submit()} className="kd-key kd-key-ok">{t("kd.gate.ok")}</Pill>
      </div>
      <Pill variant="ghost" onClick={onCancel} className="kd-big mt-2">{t("kd.gate.cancel")}</Pill>
    </div>
  )
}
