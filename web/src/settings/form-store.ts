import type { ReactNode } from "react"
import { create } from "zustand"

/** Open state of the settings form (the TV app's `Form`, tv/crates/leen/src/screens/setup.rs), kept out of form.tsx so the sections that open one do not load the page twice. */

/** `own`: `run` says what is wrong with it, so the form neither asks for it nor marks it optional. */
export type FormField = { label: string; placeholder?: string; value?: string; secret?: boolean; optional?: boolean; own?: boolean; type?: "email" | "url" }
/** What sending it leads to: nothing (the form closes), a word to say as it closes, or the next form. What it throws is shown under the fields. */
export type FormNext = void | string | FormDef
/** `body` = a page with something else in place of the fields and the button (sign in with your phone). `also` = a second button, to another page. */
export type FormDef = { title: string; intro: string; fields: FormField[]; also?: { label: string; open: () => void } } & ({ submit: string; run: (values: string[]) => FormNext | Promise<FormNext>; body?: undefined } | { body: ReactNode; submit?: undefined; run?: undefined })

export const useForm = create<{ def: FormDef | null; n: number }>(() => ({ def: null, n: 0 }))
export const openForm = (def: FormDef) => useForm.setState((s) => ({ def, n: s.n + 1 }))
export const closeForm = () => useForm.setState({ def: null })
