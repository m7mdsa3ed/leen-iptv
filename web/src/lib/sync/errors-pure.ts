// Pure core of the error-log upload (no '@/' imports, no DOM) so `node scripts/errlog.check.ts` can run it.
import type { ErrEntry } from "../errlog-pure.ts"
import type { ErrorReport } from "../api/ports.ts"

/** id -> `last` of the version already uploaded */
export type Sent = Record<string, number>
export const BATCH = 100

/** Entries not uploaded yet, or that happened again since (their `last` moved), oldest first so a partial upload keeps order. */
export function pendingReports(list: ErrEntry[], sent: Sent): ErrEntry[] {
  return list.filter((e) => sent[e.id] !== e.last).reverse()
}

/** Sent map trimmed to entries the log still has (a cleared or pruned row is forgotten). */
export function keepSent(sent: Sent, list: ErrEntry[]): Sent {
  const out: Sent = {}
  for (const e of list) if (sent[e.id] !== undefined) out[e.id] = sent[e.id]
  return out
}

const iso = (n: number) => new Date(n).toISOString()
/** One log entry as an error_reports row (the entry is already redacted by errlog-pure). */
export function toReport(e: ErrEntry, dev: { device: string; version: string; mode: string; ua: string }, now: number): ErrorReport {
  return {
    device_id: dev.device, entry_id: e.id, kind: e.kind, level: e.level, msg: e.msg, detail: e.detail ?? null, ctx: e.ctx ?? null, route: e.route ?? null,
    data: e.data ?? null, n: e.n, first_at: iso(e.at), last_at: iso(e.last), times: (e.times ?? [e.last]).map(iso),
    app_version: dev.version.slice(0, 40), mode: dev.mode, user_agent: dev.ua.slice(0, 500), updated_at: iso(now),
  }
}
