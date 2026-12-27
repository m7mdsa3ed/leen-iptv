import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ChevronRight, KeyRound, List, Puzzle, SatelliteDish, Server, Tv } from "lucide-react"
import { Pill } from "@/components/gtv"
import { Shell } from "@/components/tv/ui"
import { checkSource } from "@/lib/catalog"
import { isTv } from "@/lib/device"
import { t, useT } from "@/lib/i18n"
import { jellyfinServerInfo, jellyfinSignIn, normServer, quickConnectCheck, quickConnectEnabled, quickConnectFinish, quickConnectStart, type JfAuth } from "@/lib/jellyfin"
import { useRoute } from "@/lib/nav"
import { explain } from "@/lib/net"
import { checkPin, createPin, pickConnection, plexServers, type PlexServer } from "@/lib/plex"
import { useApp } from "@/lib/store"
import type { Source } from "@/lib/types"
import { openForm, type FormField } from "@/settings/form-store"
import { stremioForm } from "@/settings/stremio-sign-in"

/* Adding a source, as the TV app does it (tv/crates/leen/src/screens/setup.rs): pick a kind, then its sign-in, each a page of its own (settings/form.tsx). */

const save = (s: Omit<Source, "id">) => {
  useApp.getState().addSource(s)
  useRoute.getState().reset("home") // App loads it
}
/** What a server said, in words: the form takes a network TypeError for the sync server's. */
const ask = <T,>(p: Promise<T>) => p.catch((e) => { throw new Error(explain(e, "Add source")) })
const trimEnd = (v: string) => v.replace(/\/+$/, "")
const field = (label: string, more?: Partial<FormField>): FormField => ({ label: t(label), ...more })
/** The name starts filled in, as on the TV. */
const named = (value: string, example: string) => field("pages.sources.name", { value, placeholder: t(example) })

function address(v: string) {
  if (!/^https?:\/\/\S+/i.test(v)) throw new Error(t("settings.sources.err.url"))
  return v
}

function m3uForm() {
  openForm({
    title: t("pages.sources.m3u"), intro: t("pages.sources.m3u.intro"), submit: t("pages.sources.connect"),
    fields: [
      named("IPTV", "pages.sources.m3u.example"),
      field("pages.sources.playlistUrl", { placeholder: "http://provider.example/get.php?…", type: "url" }),
      field("pages.sources.guideUrl", { placeholder: "http://…/xmltv.xml.gz", type: "url", optional: true }),
    ],
    run: async ([name, url, epgUrl]) => {
      const s: Omit<Source, "id"> = { name, type: "m3u", url: address(url), ...(epgUrl ? { epgUrl } : {}) }
      await ask(checkSource({ ...s, id: "new" }, useApp.getState().settings.proxy))
      save(s)
    },
  })
}

function streamForm() {
  openForm({
    title: t("pages.sources.stream"), intro: t("pages.sources.stream.intro"), submit: t("pages.sources.add"),
    fields: [
      named("Live stream", "pages.sources.stream.example"),
      field("pages.sources.streamUrl", { placeholder: "http://provider.example/live/channel.m3u8", type: "url" }),
    ],
    run: ([name, url]) => {
      if (!/^https?:\/\/\S+/i.test(url)) throw new Error(t("pages.sources.badStream", { url }))
      save({ name, type: "stream", url })
    },
  })
}

function xtreamForm() {
  openForm({
    title: t("pages.sources.xtream.title"), intro: t("pages.sources.xtream.intro"), submit: t("pages.sources.signIn"),
    fields: [
      named("IPTV", "pages.sources.xtream.example"),
      field("pages.sources.server", { placeholder: "http://line.provider.example:8080", type: "url" }),
      field("pages.sources.user"),
      field("pages.sources.pass", { secret: true }),
    ],
    run: async ([name, server, user, pass]) => {
      const s: Omit<Source, "id"> = { name, type: "xtream", server: trimEnd(address(server)), user, pass }
      await ask(checkSource({ ...s, id: "new" }, useApp.getState().settings.proxy))
      save(s)
    },
  })
}

/* ---------- Jellyfin: the address, then a Quick Connect code or the password ---------- */

type Jf = { server: string; name: string; id: string }
const saveJf = (j: Jf, a: JfAuth) => save({ name: j.name || "Jellyfin", type: "jellyfin", server: j.server, token: a.token, userId: a.userId, serverId: j.id })

function jellyfinForm() {
  openForm({
    title: "Jellyfin", intro: t("pages.sources.jellyfin.intro"), submit: t("pages.sources.next"),
    fields: [field("pages.sources.serverAddress", { placeholder: "http://192.168.1.20:8096", type: "url" })],
    run: async ([v]) => {
      const server = normServer(v)
      const info = await ask(jellyfinServerInfo(server))
      const qc = await quickConnectEnabled(server).catch(() => false) // off or unknown: the password form is offered
      return {
        title: t("pages.sources.signInTo", { name: info.name }), intro: t("pages.sources.jfAt", { version: info.version, server }),
        fields: [], body: <JellyfinSignIn jf={{ server, name: info.name, id: info.id }} qc={qc} />,
      }
    },
  })
}

function passwordForm(jf: Jf) {
  openForm({
    title: t("pages.sources.password.title"), intro: t("pages.sources.password.intro"), submit: t("pages.sources.signIn"),
    fields: [field("pages.sources.user"), field("pages.sources.pass", { secret: true, optional: true })],
    run: async ([user, pass]) => { saveJf(jf, await ask(jellyfinSignIn(jf.server, user, pass))) },
  })
}

const Spinner = () => <div aria-hidden className="size-6 shrink-0 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />
const Code = ({ children }: { children: string }) => <div dir="ltr" className="max-w-full rounded-[1.5rem] bg-surface-2 px-10 py-6 text-6xl font-bold tracking-[0.3em] text-accent-blue md:text-[5rem]">{children}</div>
const Problem = ({ children }: { children: string }) => <p role="alert" className="text-base text-destructive md:text-xl">{children}</p>

/** Calls `check` every 2 s until it answers true or throws; never two at once, and nothing after the page is left. */
function usePoll(on: boolean, check: (live: () => boolean) => Promise<boolean>, fail: (why: string) => void) {
  useEffect(() => {
    if (!on) return
    let live = true, timer = 0
    const tick = async () => {
      try { if (await check(() => live)) return } catch (e) { if (live) fail(explain(e, "Add source")); return }
      if (live) timer = window.setTimeout(tick, 2000)
    }
    timer = window.setTimeout(tick, 2000)
    return () => { live = false; clearTimeout(timer) }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
}

function JellyfinSignIn({ jf, qc }: { jf: Jf; qc: boolean }) {
  const tr = useT()
  const [code, setCode] = useState<{ secret: string; code: string }>()
  const [err, setErr] = useState("")
  useEffect(() => { if (qc) quickConnectStart(jf.server).then(setCode, (e) => setErr(explain(e, "Add source"))) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  usePoll(!!code, async (live) => {
    if (!(await quickConnectCheck(jf.server, code!.secret))) return false
    const a = await quickConnectFinish(jf.server, code!.secret)
    if (live()) saveJf(jf, a)
    return true
  }, setErr)
  return (
    <div className="flex flex-col items-start gap-6">
      {qc ? (<>
        <div className="flex flex-col gap-2">
          <h3 className="text-2xl font-semibold">{tr("pages.sources.quickConnect")}</h3>
          <p className="text-base text-muted-foreground md:text-xl">{tr("pages.sources.qcHelp")}</p>
        </div>
        {code ? <div className="flex flex-wrap items-center gap-6"><Code>{code.code}</Code><Spinner /></div> : !err && <Spinner />}
      </>) : <p className="text-base text-muted-foreground md:text-xl">{tr("pages.sources.qcOff")}</p>}
      {err && <Problem>{err}</Problem>}
      <Pill data-autofocus="" variant={qc ? "ghost" : "primary"} onClick={() => passwordForm(jf)}><KeyRound />{tr("pages.sources.usePassword")}</Pill>
    </div>
  )
}

/* ---------- Plex: a code for plex.tv/link, then the server ---------- */

const plexForm = () => openForm({ title: t("pages.sources.plexTitle"), intro: t("pages.sources.plexEnter"), fields: [], body: <PlexLink /> })

function PlexLink() {
  const tr = useT()
  const [pin, setPin] = useState<{ id: number; code: string }>()
  const [err, setErr] = useState("")
  useEffect(() => { createPin().then(setPin, (e) => setErr(explain(e, "Add source"))) }, [])
  usePoll(!!pin, async (live) => {
    const token = await checkPin(pin!.id)
    if (token && live()) openForm({ title: t("pages.sources.plexTitle"), intro: t("pages.sources.plexChoose"), fields: [], body: <PlexServers token={token} /> })
    return !!token
  }, setErr)
  if (err) return <Problem>{err}</Problem>
  if (!pin) return <Spinner />
  return (
    <div className="flex flex-col items-start gap-6">
      <Code>{pin.code}</Code>
      <div className="flex items-center gap-4 text-base text-muted-foreground md:text-xl">{tr("pages.sources.plexWaiting")}<Spinner /></div>
    </div>
  )
}

function PlexServers({ token }: { token: string }) {
  const tr = useT()
  const [list, setList] = useState<PlexServer[]>()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    plexServers(token).then(setList, (e) => setErr(explain(e, "Add source")))
    return () => { live.current = false }
  }, [token])
  const connect = async (s: PlexServer) => {
    if (busy) return
    setBusy(true); setErr("")
    try {
      const server = await pickConnection(s)
      if (live.current) save({ name: s.name, type: "plex", server, token: s.token, serverId: s.id, conns: s.connections, connMode: "auto" })
    } catch (e) { if (live.current) { setErr(`${s.name}: ${explain(e, "Add source")}`); setBusy(false) } }
  }
  return (
    <div className="flex w-full max-w-[35rem] flex-col gap-4">
      {!list && !err && <Spinner />}
      {list && !list.length && <Problem>{tr("pages.sources.plexNone")}</Problem>}
      {list?.map((s, i) => (
        <Pill key={s.id} data-autofocus={i === 0 ? "" : undefined} variant="ghost" className="min-h-16 justify-start gap-3" onClick={() => void connect(s)}>
          <Server /><span dir="auto" className="truncate">{s.owned ? s.name : tr("pages.sources.plexShared", { name: s.name })}</span>
        </Pill>
      ))}
      {busy && <Spinner />}
      {err && <Problem>{err}</Problem>}
    </div>
  )
}

/* ---------- the kinds ---------- */

const IPTV = "#52ccc7"
const KINDS = [
  ["m3u", List, IPTV, m3uForm],
  ["stream", Tv, IPTV, streamForm],
  ["xtream", SatelliteDish, IPTV, xtreamForm],
  ["jellyfin", Server, "#9e85f2", jellyfinForm],
  ["plex", Tv, "#fab833", plexForm],
  ["stremio", Puzzle, "#e67abd", () => stremioForm()],
] as const

export default function Sources() {
  const tr = useT()
  const back = useRoute((s) => s.back)
  const has = useApp((s) => s.sources.length > 0)
  const page = (
    <div className="flex max-w-[45rem] flex-col gap-4 pb-8">
      {has && !isTv && <button type="button" data-nav data-pill onClick={() => back()} className="sp-set-back self-start"><ArrowLeft aria-hidden className="rtl-flip size-4" />{tr("common.back")}</button>}
      <header className="mb-2 flex flex-col gap-2">
        <h1 className="text-3xl font-bold md:text-[2.5rem]">{tr("pages.sources.title")}</h1>
        <p className="text-base text-muted-foreground md:text-lg">{tr("pages.sources.pick")}</p>
      </header>
      <div data-nav-group className="flex flex-col gap-3">
        {KINDS.map(([k, Icon, color, open], i) => (
          <button key={k} type="button" data-nav data-pill data-autofocus={i === 0 ? "" : undefined} onClick={open} className="flex min-h-[5.2rem] items-center gap-4 rounded-[1.1rem] border border-foreground/10 bg-surface px-5 py-3 text-start">
            <span aria-hidden className="grid size-[2.8rem] shrink-0 place-items-center rounded-[.9rem]" style={{ color, background: `${color}2e` }}><Icon className="size-[1.4rem]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold md:text-[1.4rem]">{tr(`pages.sources.${k}`)}</span>
              <span className="block text-sm opacity-60 md:text-[.95rem]">{tr(`pages.sources.${k}.desc`)}</span>
            </span>
            <ChevronRight aria-hidden className="rtl-flip size-6 shrink-0 opacity-40" />
          </button>
        ))}
      </div>
    </div>
  )
  // nothing added yet: no tabs to show, they would all be empty
  if (!has) return <div data-setup className="h-full overflow-y-auto bg-background px-[var(--gx)] pt-[max(3rem,var(--safe-t))] pb-[max(2rem,var(--safe-b))]">{page}</div>
  return (
    <Shell page="settings" title={tr("pages.sources.title")}>
      <div className="under-top under-bottom -ms-[var(--gs)] -me-[var(--gx)] overflow-y-auto ps-[var(--gs)] pe-[var(--gx)]">{page}</div>
    </Shell>
  )
}
