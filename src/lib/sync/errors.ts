import pkg from "../../../package.json"
import { syncBackend as api } from "@/lib/api"
import { isTv } from "../device"
import { errorsReady, logError, useErrors } from "../errlog"
import { ERR_DAYS } from "../errlog-pure"
import { useApp } from "../store"
import { sharedAuth } from "./index"
import { BATCH, keepSent, pendingReports, toReport, type Sent } from "./errors-pure"

/* Error-log upload: a signed-in device copies its error log (Settings > Logs, already redacted) into the Supabase table error_reports,
   one row per entry per device; a repeat re-uploads its row (count, last time, latest facts). Debounced 10 s, batches of BATCH,
   5 minutes of back-off after a failure. settings.errorUpload === false turns it off (device-local). */
const DEV = "leen-err-device", SENT = "leen-err-sent"
const WAIT = 10_000, BACKOFF = 5 * 60_000
let timer = 0, running = false, pausedUntil = 0, pruned = false

const device = () => {
  try {
    let id = localStorage.getItem(DEV)
    if (!id) { id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; localStorage.setItem(DEV, id) }
    return id
  } catch { return "unknown" }
}
const readSent = (): Sent => { try { return (JSON.parse(localStorage.getItem(SENT) || "{}") as Sent) || {} } catch { return {} } }
const writeSent = (s: Sent) => { try { localStorage.setItem(SENT, JSON.stringify(s)) } catch { /* storage full: rows are re-sent later, the upsert is idempotent */ } }
const on = () => useApp.getState().settings.errorUpload !== false
const mode = () => (isTv ? "tv" : matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop")

async function upload() {
  if (running || !on() || Date.now() < pausedUntil) return
  running = true
  try {
    const auth = await sharedAuth()
    if (!auth) return
    const list = useErrors.getState().list
    let sent = keepSent(readSent(), list)
    const todo = pendingReports(list, sent)
    const dev = { device: device(), version: pkg.version, mode: mode(), ua: navigator.userAgent }
    for (let i = 0; i < todo.length; i += BATCH) {
      const part = todo.slice(i, i + BATCH)
      await api.errorsPut(auth.cfg, auth.session, part.map((e) => toReport(e, dev, Date.now())))
      sent = { ...sent }; for (const e of part) sent[e.id] = e.last
      writeSent(sent)
    }
    if (!todo.length) writeSent(sent)
    if (!pruned) { pruned = true; await api.errorsPrune(auth.cfg, auth.session, new Date(Date.now() - ERR_DAYS * 864e5).toISOString()) }
  } catch (e) {
    pausedUntil = Date.now() + BACKOFF
    logError(e, { level: "warn", ctx: "Error log upload" })
  } finally { running = false }
}

const soon = (ms = WAIT) => { if (!timer) timer = window.setTimeout(() => { timer = 0; void upload() }, ms) }

/** Upload now (Settings > Logs), skipping the back-off. */
export function uploadErrorsNow() { pausedUntil = 0; clearTimeout(timer); timer = 0; return upload() }

let started = false
/** Started once by initSync when sync is configured. */
export function startErrorUpload() {
  if (started) return
  started = true
  void errorsReady().then(() => {
    soon(3000)
    useErrors.subscribe((s, p) => { if (s.list !== p.list) soon() })
    window.addEventListener("online", () => soon(2000))
    window.setInterval(() => soon(0), BACKOFF) // signed in later, or a back-off that ran out with nothing new logged
    document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(timer); timer = 0; void upload() } })
  })
}
