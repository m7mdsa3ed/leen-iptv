import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Clock, TriangleAlert } from "lucide-react"
import { Pill } from "@/components/gtv"
import { isSubmit } from "@/components/tv/keyboard"
import { Leaves } from "@/components/tv/leaves"
import { isTv } from "@/lib/device"
import { useT } from "@/lib/i18n"
import { focusFirst, useRoute } from "@/lib/nav"
import { useNotify } from "@/lib/notify"
import { useAct } from "./AccountSync"
import { Field } from "./controls"
import { closeForm, openForm, useForm, type FormDef } from "./form-store"

/** One thing to type in, on a page of its own: the title, what it is for, the fields and one button (the TV app's `Form`). */
export function FormModal() {
  const { def, n } = useForm()
  const route = useRoute((s) => s.stack[s.stack.length - 1].name)
  useEffect(() => closeForm, [route]) // the page it was opened on is left
  return def && <FormPage key={n} def={def} />
}

function FormPage({ def }: { def: FormDef }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState(() => def.fields.map((f) => f.value ?? ""))
  const a = useAct(def.title)
  useEffect(() => { requestAnimationFrame(focusFirst) }, [])
  const send = () => {
    if (a.busy || !def.run) return
    void a.run(async () => {
      const missing = def.fields.find((f, i) => !f.optional && !f.own && !values[i].trim())
      if (missing) throw new Error(t("settings.form.needed", { field: missing.label }))
      const next = await def.run(values.map((v) => v.trim()))
      if (useForm.getState().def !== def) return // left while it was being checked
      if (typeof next === "object") return openForm(next)
      closeForm()
      if (next) useNotify.getState().push({ title: next })
    })
  }
  /** Enter goes to the next field, then to the button. */
  const step = (i: number) => ref.current?.querySelectorAll<HTMLElement>("input, [data-send]")[i + 1]?.focus()
  return (
    <div ref={ref} data-modal role="dialog" aria-modal="true" aria-label={def.title} className="m-fade fixed inset-0 z-50 overflow-y-auto bg-background px-[var(--gx)] pt-[max(1.5rem,var(--safe-t))] pb-[max(2rem,var(--safe-b))] text-foreground">
      <Leaves />
      <div className="flex max-w-[41rem] flex-col gap-6">
        {!isTv && <button type="button" data-nav data-pill onClick={closeForm} className="sp-set-back self-start"><ArrowLeft aria-hidden className="rtl-flip size-4" />{t("common.back")}</button>}
        <header className="flex flex-col gap-3">
          <h2 className="text-3xl font-bold md:text-[2.5rem]">{def.title}</h2>
          <p className="text-base text-muted-foreground md:text-xl">{def.intro}</p>
        </header>
        {def.fields.map((f, i) => (
          <Field key={f.label} className="max-w-none" data-autofocus={i === 0 ? "" : undefined}
            label={f.optional ? `${f.label} ${t("settings.form.optional")}` : f.label} placeholder={f.placeholder}
            type={f.secret ? "password" : f.type} inputMode={f.type} dir={f.secret || f.type ? "ltr" : "auto"}
            value={values[i]} onChange={(v) => setValues((c) => c.map((x, j) => (j === i ? v : x)))}
            onKeyDown={(e) => { if (isSubmit(e)) { e.preventDefault(); if (i === def.fields.length - 1) send(); else step(i) } }} />
        ))}
        {def.body ?? (
          <Pill data-send="" variant="primary" className="mt-2 min-w-[13rem] self-start" disabled={a.busy} onClick={send}>
            {a.busy ? <Clock /> : <Check />}{a.busy ? t("settings.form.checking") : def.submit}
          </Pill>
        )}
        {def.also && <Pill variant="ghost" className="self-start" onClick={() => { closeForm(); def.also!.open() }}>{def.also.label}</Pill>}
        {a.err && <p role="alert" className="flex items-start gap-3 text-base text-destructive md:text-xl"><TriangleAlert aria-hidden className="mt-1 size-5 shrink-0" />{a.err}</p>}
      </div>
    </div>
  )
}
