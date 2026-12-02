// The data-access layer. Feature code talks to the outside world ONLY through these ports; the adapter
// behind each one (Supabase today, a real API later) is chosen in api/index.ts, never imported directly.

/** A sync/auth backend config: `url` is the API endpoint, `anonKey` the public key it expects. Adapters interpret both. */
export type SyncConfig = { url: string; anonKey: string }
/** A signed-in session (GoTrue shape; another adapter maps its own onto it). */
export type SyncSession = { access: string; refresh: string; exp: number; id: string; email: string }
export type PlaybackPresence = {
  device_id: string; device_name: string; profile_name: string; item_id: string; item_name: string
  item_kind: "live" | "movie" | "episode"; status: "playing" | "paused"
  position: number; duration: number; updated_at: string
}

/** The persistence + auth backend. Everything src/lib/sync does goes through this port. */
export interface SyncBackend {
  id: string
  loadConfig(): SyncConfig
  readonly envConfigured: boolean
  badKey(key: string): string | null
  normUrl(url: string): string
  redirectTo(): string
  parseAuthHash(hash: string): { type: string; access: string; refresh: string; exp: number } | null
  otpSend(c: SyncConfig, email: string): Promise<unknown>
  otpVerify(c: SyncConfig, email: string, token: string): Promise<SyncSession | null>
  password(c: SyncConfig, email: string, password: string): Promise<SyncSession | null>
  signUp(c: SyncConfig, email: string, password: string): Promise<SyncSession | null>
  recover(c: SyncConfig, email: string): Promise<unknown>
  updatePassword(c: SyncConfig, accessToken: string, password: string): Promise<unknown>
  user(c: SyncConfig, accessToken: string): Promise<{ id: string; email?: string }>
  refresh(c: SyncConfig, s: SyncSession): Promise<SyncSession | null>
  rpc(c: SyncConfig, name: string, body: unknown, token?: string): Promise<unknown>
  logout(c: SyncConfig, s: SyncSession): Promise<unknown>
  pull(c: SyncConfig, s: SyncSession): Promise<{ row: { data: string; updated_at: string } | null; serverTime?: number }>
  push(c: SyncConfig, s: SyncSession, data: string, base: string | null, at: string): Promise<boolean>
  del(c: SyncConfig, s: SyncSession): Promise<unknown>
  /** shared metadata cache (server table meta_cache) */
  metaGet(c: SyncConfig, s: SyncSession, key: string): Promise<{ data: unknown; fetched_at: string } | null>
  metaCount(c: SyncConfig, s: SyncSession): Promise<{ total: number; ids: number }>
  metaPut(c: SyncConfig, s: SyncSession, key: string, data: unknown): Promise<unknown>
  /** unified metadata vault (server table meta_vault): one merged record per title, shared by every account */
  vaultGet(c: SyncConfig, s: SyncSession, key: string): Promise<{ data: unknown; fetched_at: string } | null>
  vaultPut(c: SyncConfig, s: SyncSession, key: string, data: unknown, ttlDays: number): Promise<unknown>
  vaultCount(c: SyncConfig, s: SyncSession): Promise<number | null>
  presencePut(c: SyncConfig, s: SyncSession, presence: PlaybackPresence): Promise<unknown>
  presenceGet(c: SyncConfig, s: SyncSession): Promise<PlaybackPresence[]>
  presenceRemove(c: SyncConfig, s: SyncSession, deviceId: string, itemId: string): Promise<unknown>
  presencePrune(c: SyncConfig, s: SyncSession, before: string): Promise<unknown>
  /** error log upload (server table error_reports): upsert this device's rows, drop own rows last seen before `before` */
  errorsPut(c: SyncConfig, s: SyncSession, rows: ErrorReport[]): Promise<unknown>
  errorsPrune(c: SyncConfig, s: SyncSession, before: string): Promise<unknown>
}
/** One error-log entry as stored in error_reports (see src/lib/sync/errors-pure.ts). */
export type ErrorReport = {
  device_id: string; entry_id: string; kind: string; level: string; msg: string; detail: string | null; ctx: string | null; route: string | null
  data: Record<string, string> | null; n: number; first_at: string; last_at: string; times: string[]; app_version: string; mode: string; user_agent: string; updated_at: string
}
