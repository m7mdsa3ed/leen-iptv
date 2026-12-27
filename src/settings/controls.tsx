import { useState, type ComponentProps, type ReactNode } from "react"
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, Circle, Power as PowerIcon, type LucideIcon } from "lucide-react"
import { ActionsMenu } from "@/components/tv/actions-menu"
import { useLayoutId } from "@/layouts"
import { TextInput } from "@/components/tv/text-input"
import { Pill, RoundButton } from "@/components/gtv"
import { Toggle } from "@/components/gtv/toggle"
import { useRoute } from "@/lib/nav"
import { cn } from "@/lib/utils"
import { useT } from "@/lib/i18n"
import type { SectionKey } from "./sections"

/** The ONLY building blocks sections may use, so every layout renders every section consistently. */
export { Pill, RoundButton, Toggle }

/** Rounded surface block. Optional title/description header. Sections stack several of these. */
export function SectionCard({ title, description, children, className }: { title?: ReactNode; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section data-set-card className={cn("flex flex-col gap-3 rounded-[28px] bg-surface p-5 text-foreground md:p-6", className)}>
      {(title || description) && (
        <header className="flex flex-col gap-1">
          {title && <h3 className="text-xl font-medium">{title}</h3>}
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </header>
      )}
      {children}
    </section>
  )
}

/** A caption over a group of rows ("Source health"), as the TV app has it. */
export function Group({ title, description, children }: { title: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <div data-set-group className="flex flex-col gap-2">
      <h3 data-set-caption className="px-1 text-sm font-semibold text-muted-foreground">{title}</h3>
      <SectionCard>{children}</SectionCard>
      {description && <p className="px-1 text-sm text-muted-foreground">{description}</p>}
    </div>
  )
}

/** The colour of a row's icon: what it is about, or how it is doing. */
export type Tone = "accent" | "ok" | "bad" | "plain"

const SAY = { ok: "text-[#2f7a55] dark:text-[#5fbf8f]", warn: "text-accent-blue", bad: "text-destructive" }

/** Label/description left, control(s) right (wraps under on narrow screens). `stack` puts the control below. `icon` leads the row (Spotlight); `bad` = the description says something is wrong, `say` colours it.
    The label grows 9999x faster than the controls: beside it they keep their own width, pushed onto a line of their own they fill it (.fill-wrap, index.css). */
export function Row({ label, description, children, stack, className, icon: Icon, tone = "accent", color, bad, say = bad ? "bad" : undefined }: { label: ReactNode; description?: ReactNode; children?: ReactNode; stack?: boolean; className?: string; icon?: LucideIcon; tone?: Tone; color?: string; bad?: boolean; say?: keyof typeof SAY }) {
  return (
    // a group: Up/Down treat a row's control as lying under the whole row, so a switch / button at its far end is never skipped by a later row's left-aligned control
    <div data-nav-group data-set-row={stack ? "stack" : ""} className={cn("flex gap-x-6 gap-y-3", stack ? "flex-col" : "flex-wrap items-center justify-between", className)}>
      <div className={cn("flex min-w-0 items-center gap-4", !stack && "shrink grow-[9999] basis-56")}>
        {Icon && <span aria-hidden data-set-ico={tone} style={color ? { color } : undefined}><Icon /></span>}
        <div className="min-w-0">
          <div className="text-base font-medium">{label}</div>
          {description && <div className={cn("text-sm", say ? SAY[say] : "text-muted-foreground")}>{description}</div>}
        </div>
      </div>
      {children != null && <div className={cn("flex min-w-0 flex-wrap items-center gap-2", stack ? "m-fill" : "fill-wrap grow")}>{children}</div>}
    </div>
  )
}

/** A whole-row switch: label and description left, the switch right, ONE full-width control (a lone 70px switch at the far end is skipped by Up/Down and is a small target).
    Spotlight says On or Off in words, like the TV app. */
export function ToggleRow({ label, description, checked, onChange, disabled, icon: Icon, tone = "plain" }: { label: string; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; icon?: LucideIcon; tone?: Tone }) {
  if (useLayoutId() !== "spotlight") return <Toggle label={label} description={description} checked={checked} onChange={onChange} disabled={disabled} className="rounded-2xl py-3" data-set-toggle />
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} data-nav data-pill data-set-switch disabled={disabled} onClick={() => onChange(!checked)}>
      {Icon && <span aria-hidden data-set-ico={tone}><Icon /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{label}</span>
        {description && <span className="block text-sm text-muted-foreground">{description}</span>}
      </span>
      <OnOff on={checked} />
    </button>
  )
}
const OnOff = ({ on }: { on: boolean }) => {
  const t = useT()
  return <span aria-hidden className="sp-onoff" data-on={on ? "" : undefined}><span key={String(on)} className="sp-onoff-ico">{on ? <Check /> : <Circle />}</span>{t(on ? "settings.on" : "settings.off")}</span>
}
/** On / Off as a button of its own, for a row with more to press. */
export const Power = ({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) =>
  <button type="button" role="switch" aria-checked={on} aria-label={label} data-nav data-pill onClick={() => onChange(!on)} className="sp-power inline-flex min-h-11 shrink-0 rounded-full"><OnOff on={on} /></button>

/** A row whose button says what pressing it does, as the TV app's Playback and Subtitles have it. Another layout: the usual switch. */
export function TurnRow({ label, description, checked, onChange }: { label: string; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  const t = useT()
  if (useLayoutId() !== "spotlight") return <ToggleRow label={label} description={description} checked={checked} onChange={onChange} />
  return <Row label={label} description={description}><Pill onClick={() => onChange(!checked)}><PowerIcon />{t(checked ? "settings.turnOff" : "settings.turnOn")}</Pill></Row>
}

/** A few choices under their words, the picked one filled (the TV app's `choices`). Many of them, or another layout: the usual picker. */
export function Choice<T extends string | number>({ label, description, value, options, onChange }: { label: string; description?: ReactNode; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  if (useLayoutId() !== "spotlight" || options.length > 5) return <Row label={label} description={description} stack><Segmented label={label} value={value} options={options} onChange={onChange} /></Row>
  return (
    <div data-set-choice>
      <div className="text-base font-medium">{label}</div>
      {description && <div className="text-sm text-muted-foreground">{description}</div>}
      <div role="radiogroup" aria-label={label} data-nav-group className="mt-3 flex flex-wrap gap-2.5">
        {options.map((o) => (
          <Pill key={String(o.value)} role="radio" aria-checked={o.value === value} variant={o.value === value ? "primary" : "tonal"} onClick={() => o.value !== value && onChange(o.value)}>{o.value === value ? <Check /> : <Circle />}{o.label}</Pill>
        ))}
      </div>
    </div>
  )
}

/** One value stepped with Left and Right, or its arrows (the TV app's `< value >`). Another layout: the usual picker. */
export function Stepper<T extends string | number>({ label, description, value, options, onChange, wrap = true }: { label: string; description?: ReactNode; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; wrap?: boolean }) {
  const spot = useLayoutId() === "spotlight"
  const n = options.length, at = Math.max(0, options.findIndex((o) => o.value === value))
  const step = (d: number) => { const j = wrap ? (at + d + n) % n : Math.min(n - 1, Math.max(0, at + d)); if (j !== at) onChange(options[j].value) }
  if (!spot) return <Row label={label} description={description} stack><Segmented label={label} value={value} options={options} onChange={onChange} /></Row>
  return (
    <Row label={label} description={description}>
      <div dir="ltr" role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={at} aria-valuemin={0} aria-valuemax={n - 1} aria-valuetext={options[at]?.label} data-nav data-pill data-round className="sp-step"
        onClick={(e) => step((e.target as Element).closest("[data-back]") ? -1 : 1)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0
          if (!d) return
          e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation()
          step(d)
        }}>
        <span aria-hidden data-back className="sp-step-arrow"><ChevronLeft /></span>
        <span key={String(value)} dir="auto" className="sp-step-value">{options[at]?.label}</span>
        <span aria-hidden className="sp-step-arrow"><ChevronRight /></span>
      </div>
    </Row>
  )
}

/** A row that opens a page of its own under this section. */
export function OpenRow({ to, ...row }: Omit<ComponentProps<typeof Row>, "children"> & { to: SectionKey }) {
  const t = useT()
  const replace = useRoute((s) => s.replace)
  return <Row {...row}><Pill onClick={() => replace("settings", { sec: to })}>{t("settings.open")}<ChevronRight className="rtl-flip" /></Pill></Row>
}

/** Labelled text input with an inline validation message (shown when `error` is set). */
export function Field({ label, value, onChange, error, hint, className, ...p }: Omit<ComponentProps<typeof TextInput>, "onChange" | "value" | "className"> & { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; className?: string }) {
  return (
    <label className={cn("flex w-full max-w-[32rem] flex-col gap-1.5", className)}>
      <span className="text-sm text-muted-foreground">{label}</span>
      <TextInput data-nav dir="auto" autoComplete="off" spellCheck={false} aria-invalid={error ? true : undefined} {...p} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full rounded-2xl text-base focus-visible:ring-0 md:text-lg [html[data-mode=mobile]_&]:text-[16px]" />
      {error ? <span role="alert" className="text-sm text-destructive">{error}</span> : hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

/** 2-5 mutually exclusive options as pills. Spotlight: ONE value chip that opens a pick list (tvOS / Android TV style: a row stays one line, the choices live in a menu). */
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  const spot = useLayoutId() === "spotlight"
  if (spot) {
    const cur = options.find((o) => o.value === value)?.label ?? String(value)
    return (
      <ActionsMenu items={options.map((o) => ({ label: o.label, checked: o.value === value, run: () => o.value !== value && onChange(o.value) }))} trigger={(m) => (
        <button type="button" data-nav data-pill aria-haspopup="menu" aria-expanded={m.open} aria-label={label ? `${label}: ${cur}` : cur} onClick={m.toggle} className="sp-pick">
          <span dir="auto" className="min-w-0 truncate">{cur}</span><ChevronsUpDown aria-hidden className="size-4 shrink-0 opacity-60" />
        </button>
      )} />
    )
  }
  return (
    <div role="radiogroup" aria-label={label} data-nav-group className="m-fill flex flex-wrap gap-2">
      {options.map((o) => (
        <Pill key={String(o.value)} role="radio" aria-checked={o.value === value} variant={o.value === value ? "primary" : "tonal"} onClick={() => o.value !== value && onChange(o.value)}>{o.label}</Pill>
      ))}
    </div>
  )
}

/** Destructive action that needs a second press (resets on blur). */
export function ConfirmButton({ children, confirmLabel, onConfirm, disabled, className }: { children: ReactNode; confirmLabel?: ReactNode; onConfirm: () => void; disabled?: boolean; className?: string }) {
  const t = useT()
  const [armed, setArmed] = useState(false)
  return (
    <Pill variant={armed ? "primary" : "ghost"} disabled={disabled} className={className} onBlur={() => setArmed(false)} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? (confirmLabel ?? t("settings.confirm")) : children}
    </Pill>
  )
}
