import { ChevronDown, ChevronUp, Eye, EyeOff, Plus, Power as PowerIcon, RefreshCw, Trash2, TriangleAlert } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { ConfirmButton, Group, Pill, RoundButton, Row } from "../controls"
import { openForm } from "../form-store"
import { useCatalog } from "@/lib/catalog"
import { hideUrl } from "@/lib/diagnostics/redact"
import { logError } from "@/lib/errlog"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { useNotify } from "@/lib/notify"
import { useApp } from "@/lib/store"
import { accountIo, oneWrite, stremioEnv } from "@/lib/stremio"
import {
  allowed, changeAddons, changeCatalog, changePreset, effective, freshAddons, freshUser, isProtected, listed, lists,
  presetList, readPresets, readWeights, Refused, turnOn, words, type Entry, type Io, type Placed, type User, type Why,
} from "@/lib/stremio/account-pure"
import { loadAddon } from "@/lib/stremio/client"
import { text, usable } from "@/lib/stremio/core-pure"
import type { Source } from "@/lib/types"

/* Stremio settings of one source (the TV app's page of the same name): its addons, and for a signed-in account that has
   them, the catalog order and stream filters. What is written to the account goes through lib/stremio/account-pure.ts. */

const SAYS: Record<Why, string> = {
  read: "err.read", ended: "err.ended", changed: "err.changed", unconfirmed: "err.unconfirmed", backup: "err.backup", order: "err.order",
  badOrder: "err.badOrder", badFilters: "err.badFilters", lastFilter: "err.lastFilter", lastAddon: "err.lastAddon", required: "required",
  notAllowed: "notAllowed", noName: "err.noName", noWords: "err.noWords",
}
const says = (why: Why) => tn(`settings.stremio.${SAYS[why]}`)
const reason = (e: unknown): Why => {
  logError(e, { level: "warn", ctx: "Stremio settings" })
  return e instanceof Refused ? e.why : "read"
}
/** After these nothing was sent, so what plays is as it was. */
const UNSENT: Why[] = ["read", "ended", "backup", "notAllowed", "badOrder", "badFilters", "required", "lastAddon", "lastFilter"]
const toast = (body: string) => useNotify.getState().push({ title: tn("settings.stremio.title"), body })

/** What was changed takes effect: the account's addons go on the source, and it is connected and loaded again. */
function takeEffect(source: Source, entries?: Entry[]) {
  const app = useApp.getState(), now = app.sources.find((s) => s.id === source.id)
  if (!now) return
  if (entries && now.login && now.login.authKey === source.login?.authKey) app.updateSource(now.id, { login: { ...now.login, addons: usable(entries.map((e) => e.transportUrl)) } })
  useCatalog.getState().forget(now.id)
  if (now.enabled !== false) void useCatalog.getState().retry(now.id)
}

export default function StremioSection() {
  const [id] = useState(() => useRoute.getState().stack.slice(-1)[0].p?.id as string | undefined)
  const source = useApp((s) => s.sources.find((x) => x.type === "stremio" && x.id === id) ?? s.sources.find((x) => x.type === "stremio"))
  const replace = useRoute((s) => s.replace)
  useEffect(() => { if (!source) replace("settings", { sec: "sources" }) }, [source, replace])
  return source ? <Page key={`${source.id} ${source.login?.authKey ?? ""}`} source={source} /> : null
}

function Page({ source }: { source: Source }) {
  const t = useT()
  const login = source.login
  const [got, setGot] = useState<{ user: User; entries: Entry[] } | null>(null) // the account as just read
  const [failed, setFailed] = useState<Why>()
  const [busy, setBusy] = useState(false)
  const [, setTurned] = useState(0) // a filter was turned on or off: what is kept is read again

  const load = async (): Promise<Entry[] | undefined> => {
    if (!login) return
    setFailed(undefined)
    try {
      const io = accountIo(source)
      const user = await freshUser(io)
      stremioEnv().prefs!.keep(login.email, user)
      const entries = await freshAddons(io)
      for (const e of entries) hideUrl(e.transportUrl)
      setGot({ user, entries })
      return entries
    } catch (e) {
      setGot(null)
      setFailed(reason(e))
    }
  }
  useEffect(() => { void load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** One change of the account; then the page shows what Stremio has now. */
  const change = async (what: (io: Io) => Promise<void>, done?: string, reload = true) => {
    const from = document.activeElement as HTMLElement | null
    await oneWrite(async () => {
      setBusy(true)
      let why: Why | undefined
      try {
        await what(accountIo(source))
        if (done) toast(done)
      } catch (e) {
        why = reason(e)
        toast(says(why))
      }
      const entries = await load()
      if (reload && (!why || !UNSENT.includes(why))) takeEffect(source, entries)
      setBusy(false)
      // a row that moved has lost the focus
      requestAnimationFrame(() => { if (from?.isConnected && document.activeElement === document.body) from.focus() })
    })
  }

  /* ---------- addons ---------- */
  const mine = got ? listed(got.entries) : []
  const hidden = got ? new Set(got.entries.map((e) => e.transportUrl)).size - mine.length : 0
  const pasted = source.addons ?? []
  const [names, setNames] = useState<Record<string, string | false>>({}) // false = it does not answer
  useEffect(() => {
    for (const url of pasted) {
      hideUrl(url)
      loadAddon(stremioEnv(), url).then((a) => a.manifest.name, (e) => { reason(e); return false as const }).then((name) => setNames((n) => ({ ...n, [url]: name })))
    }
  }, [pasted.join(" ")]) // eslint-disable-line react-hooks/exhaustive-deps
  const hostOf = (url: string) => { try { return new URL(url).host } catch { return "addon" } }
  /** The links added here are Leen's own: no account write. */
  const paste = (addons: string[], done?: string) => {
    if (busy) return
    useApp.getState().updateSource(source.id, { addons })
    takeEffect(source)
    if (done) toast(done)
  }
  const removePasted = (url: string) => {
    if (pasted.length === 1 && !(got ? mine.length : login?.addons.length)) return toast(says("lastAddon"))
    paste(pasted.filter((u) => u !== url), t("settings.stremio.removed"))
  }

  /* ---------- order and filters: shown to an account that has them, by what was kept until it is read ---------- */
  const kept = login && failed !== "ended" ? stremioEnv().prefs!.load(login.email) : undefined
  const rights = failed === "ended" || !login ? null : got ? allowed(got.user, Date.now()) : kept ? allowed(kept, Date.now()) : null

  const order = () => {
    const saved = got && readWeights(got.user.weights)
    if (!got || saved === undefined) return null
    if (saved === null) return <p role="alert" className="px-1 text-sm text-destructive">{says("badOrder")}</p>
    const l = lists(got.entries)
    const kind = (type: string) => (type === "movie" ? t("settings.stremio.movies") : type === "series" ? t("settings.stremio.shows") : type === "tv" ? t("settings.stremio.live") : type)
    return (["board", "search"] as const).map((group) => {
      const items = effective(l, group, saved[group]).items
      const move = (c: Placed, i: number, by: -1 | 1) => void change((io) => changeCatalog(io, { group, key: c.key, hidden: c.hidden, by, beside: items[i + by].key }))
      return (
        <Group key={group} title={t(group === "board" ? "settings.stremio.home" : "settings.stremio.search")}>
          {!items.length && <p className="text-sm text-muted-foreground">{t("settings.stremio.noCatalogs")}</p>}
          {items.map((c, i) => (
            <Row key={c.key} label={<bdi>{c.title || c.name || c.id} · {kind(c.type)}</bdi>} description={<>{c.hidden && `${t("settings.stremio.hidden")} · `}<bdi>{c.addon}</bdi></>}>
              <Arrows i={i} n={items.length} move={(by) => move(c, i, by)} />
              <Pill variant="ghost" onClick={() => void change((io) => changeCatalog(io, { group, key: c.key, hidden: c.hidden }))}>
                {c.hidden ? <><Eye />{t("settings.stremio.show")}</> : <><EyeOff />{t("settings.stremio.hide")}</>}
              </Pill>
            </Row>
          ))}
        </Group>
      )
    })
  }

  const newFilter = () => {
    if (busy) return
    const field = (key: string, placeholder?: string) => ({ label: tn(`settings.stremio.${key}`), placeholder, own: true })
    openForm({
      title: tn("settings.stremio.newFilter"), intro: tn("settings.stremio.newFilter.intro"), submit: tn("settings.stremio.create"),
      fields: [field("name"), field("include", "4k, 1080p"), field("exclude", "cam, telesync")],
      run: async ([name, include, exclude]) => {
        let why: Why | undefined
        const ran = await oneWrite(async () => {
          try { await changePreset(accountIo(source), { create: { name, include: words(include), exclude: words(exclude) } }) } catch (e) { why = reason(e) }
          if (why !== "noName" && why !== "noWords") await load()
        })
        if (!ran) throw new Error(tn("settings.form.checking"))
        if (why) throw new Error(says(why))
        return tn("settings.stremio.saved")
      },
    })
  }

  const filters = () => {
    const user = got?.user.id ?? kept?.id
    const map = got || kept ? readPresets(got ? got.user.presets : kept!.presets) : undefined
    if (map === undefined || !user) return null
    if (map === null) return <p role="alert" className="px-1 text-sm text-destructive">{says("badFilters")}</p>
    const all = presetList(map)
    const toggle = (preset: string | undefined) => {
      turnOn(localStorage, user, preset)
      setTurned((n) => n + 1)
    }
    return (
      <Group title={t("settings.stremio.filters")} description={t("settings.stremio.filters.help")}>
        {!all.length && <p className="text-sm text-muted-foreground">{t("settings.stremio.noFilters")}</p>}
        {all.map((p) => {
          const on = kept?.active === p.id
          return (
            <Row key={p.id} label={<><bdi>{p.name}</bdi>{on && <span className="text-accent-blue"> · {t("settings.stremio.on")}</span>}</>}
              description={<>
                {p.include.length > 0 && <span className="block">{t("settings.stremio.includes", { words: p.include.join(", ") })}</span>}
                {p.exclude.length > 0 && <span className="block">{t("settings.stremio.excludes", { words: p.exclude.join(", ") })}</span>}
              </>}>
              <Pill onClick={() => toggle(on ? undefined : p.id)}><PowerIcon />{t(on ? "settings.stremio.turnOff" : "settings.stremio.turnOn")}</Pill>
              <ConfirmButton confirmLabel={t("settings.stremio.deleteConfirm")} onConfirm={() => void change((io) => changePreset(io, { remove: p.id, was: p }), t("settings.stremio.deleted"), false)}>
                <Trash2 />{t("settings.stremio.delete")}
              </ConfirmButton>
            </Row>
          )
        })}
        <div data-nav-group className="flex"><Pill onClick={newFilter}><Plus />{t("settings.stremio.newFilter")}</Pill></div>
      </Group>
    )
  }

  return (
    <div aria-busy={busy} className={busy ? "flex flex-col gap-4 opacity-60" : "flex flex-col gap-4"}>
      {login && !got && !failed && <p role="status" className="px-1 text-sm text-muted-foreground">{t("settings.stremio.reading")}</p>}
      {failed && <div data-nav-group className="flex flex-wrap items-center gap-3 px-1">
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><TriangleAlert aria-hidden className="size-4 shrink-0" />{says(failed)}</p>
        <Pill onClick={() => void load()}><RefreshCw />{t("settings.stremio.retry")}</Pill>
      </div>}

      <Heading title={t("settings.stremio.addons")} />
      {login && got && (
        <Group title={t("settings.stremio.account")} description={<>
          {t("settings.stremio.account.help")}
          {!got.user.canManage && <span className="block">{t("settings.stremio.notAllowed")}</span>}
          {hidden > 0 && <span className="block">{fmt.plural("settings.stremio.unused", hidden)}</span>}
        </>}>
          {!mine.length && <p className="text-sm text-muted-foreground">{t("settings.stremio.noAccountAddons")}</p>}
          {mine.map((e, i) => (
            <Row key={e.transportUrl} label={<bdi>{text(e.manifest.name) ?? hostOf(e.transportUrl)}</bdi>} description={isProtected(e) ? t("settings.stremio.required") : undefined}>
              {got.user.canManage && <>
                <Arrows i={i} n={mine.length} move={(by) => void change((io) => changeAddons(io, { url: e.transportUrl, by, beside: mine[i + by].transportUrl }))} />
                {!isProtected(e) && <ConfirmButton confirmLabel={t("settings.stremio.removeAccountConfirm")} onConfirm={() => void change((io) => changeAddons(io, { url: e.transportUrl, remove: true }), t("settings.stremio.removed"))}>
                  <Trash2 />{t("settings.stremio.remove")}
                </ConfirmButton>}
              </>}
            </Row>
          ))}
        </Group>
      )}
      <Group title={t("settings.stremio.pasted")} description={t(login ? "settings.stremio.pasted.help" : "settings.stremio.pasted.only")}>
        {!pasted.length && <p className="text-sm text-muted-foreground">{t("settings.stremio.noPasted")}</p>}
        {pasted.map((url, i) => (
          <Row key={url} label={<bdi>{names[url] === undefined ? t("settings.form.checking") : names[url] || t("settings.stremio.dead", { host: hostOf(url) })}</bdi>}>
            <Arrows i={i} n={pasted.length} move={(by) => { const next = pasted.slice(); [next[i], next[i + by]] = [next[i + by], next[i]]; paste(next) }} />
            <ConfirmButton confirmLabel={t("settings.stremio.removeConfirm")} onConfirm={() => removePasted(url)}><Trash2 />{t("settings.stremio.remove")}</ConfirmButton>
          </Row>
        ))}
      </Group>

      {rights?.order && rights.manage && <>
        <Heading title={t("settings.stremio.order")} help={t("settings.stremio.order.help")} />
        {order()}
      </>}
      {rights?.filter && filters()}
    </div>
  )
}

const Heading = ({ title, help }: { title: string; help?: ReactNode }) => (
  <header className="flex flex-col gap-1 px-1 pt-2">
    <h3 className="text-xl font-medium">{title}</h3>
    {help && <p className="text-sm text-muted-foreground">{help}</p>}
  </header>
)

function Arrows({ i, n, move }: { i: number; n: number; move: (by: -1 | 1) => void }) {
  const t = useT()
  return (
    <>
      <RoundButton label={t("settings.stremio.moveUp")} aria-disabled={i === 0} className={i === 0 ? "opacity-40" : ""} onClick={() => i > 0 && move(-1)}><ChevronUp /></RoundButton>
      <RoundButton label={t("settings.stremio.moveDown")} aria-disabled={i === n - 1} className={i === n - 1 ? "opacity-40" : ""} onClick={() => i < n - 1 && move(1)}><ChevronDown /></RoundButton>
    </>
  )
}
