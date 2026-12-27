import { useEffect, useState } from "react"
import { ExternalLink, Link2, RefreshCw } from "lucide-react"
import { Pill } from "@/components/gtv"
import { QrCode } from "@/components/QrCode"
import { useCatalog } from "@/lib/catalog"
import { isTv } from "@/lib/device"
import { t, useT } from "@/lib/i18n"
import { useRoute } from "@/lib/nav"
import { explain } from "@/lib/net"
import { useNotify } from "@/lib/notify"
import { useApp } from "@/lib/store"
import { firstAddons, stremioEnv } from "@/lib/stremio"
import { approved, checkAddon, newLink, signIn, type Account, type Link } from "@/lib/stremio/client"
import { addonUrl } from "@/lib/stremio/core-pure"
import type { Source } from "@/lib/types"
import { closeForm, openForm } from "./form-store"

/* Stremio, as the TV app does it (tv/crates/leen/src/screens/setup.rs): a code to approve on a phone that is signed in there,
   or an addon's link. All addons are one source, as a title's details, streams and subtitles come from different ones: the
   account or another addon joins the source there is. */

const CODE = 300_000 // Stremio does not say that a code is too old

/** The Stremio source there is (the one named, or the first). */
const here = (id?: string) => useApp.getState().sources.find((s) => s.type === "stremio" && (!id || s.id === id))

/** Changes the source there is and loads it again; with none yet it is added. */
function join(had: Source | undefined, changes: Partial<Source>, fresh: Omit<Source, "id" | "type" | "name">) {
  const app = useApp.getState()
  if (had) {
    app.updateSource(had.id, { ...changes, enabled: true })
    useCatalog.getState().forget(had.id)
    void useCatalog.getState().retry(had.id)
  } else app.addSource({ name: "Stremio", type: "stremio", ...fresh })
  closeForm()
  useRoute.getState().reset("home") // App loads it
}

function linkForm() {
  openForm({
    title: t("pages.sources.stremio.linkTitle"), intro: t("pages.sources.stremio.linkIntro"), submit: t("pages.sources.add"),
    fields: [{ label: t("pages.sources.stremio.link"), placeholder: "https://addon.example/manifest.json" }],
    run: async ([v]) => {
      let url: string
      try {
        url = addonUrl(v)
        await checkAddon(stremioEnv(), url)
      } catch (e) { throw new Error(explain(e, "Add source")) }
      const had = here()
      join(had, { addons: [...new Set([...(had?.addons ?? []), url])] }, { addons: firstAddons(url) })
    },
  })
}

/** `to` = sign that source in again. */
export const stremioForm = (to?: string) => openForm({ title: t("pages.sources.stremio.signIn"), intro: t("pages.sources.stremio.intro"), fields: [], body: <SignIn to={to} /> })

const spinner = <div aria-hidden className="size-6 shrink-0 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />

function SignIn({ to }: { to?: string }) {
  const tr = useT()
  const [n, setN] = useState(0) // a new code
  const [link, setLink] = useState<Link>()
  const [err, setErr] = useState("")
  const [old, setOld] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    setLink(undefined); setErr(""); setOld(false)
    newLink(stremioEnv()).then((l) => { if (live) setLink(l) }, (e) => { if (live) setErr(explain(e, "Add source")) })
    const timer = window.setTimeout(() => setOld(true), CODE)
    return () => { live = false; clearTimeout(timer) }
  }, [n])

  const waiting = !!link && !old && !err
  useEffect(() => {
    if (!link || !waiting) return
    let live = true, timer = 0
    const tick = async () => {
      const key = await approved(stremioEnv(), link).catch(() => null) // a blip on the network: keep looking
      if (!live) return
      if (!key) { timer = window.setTimeout(tick, 3000); return }
      setBusy(true)
      try {
        const login: Account = await signIn(stremioEnv(), key)
        if (!live) return
        join(here(to), { login }, { login, addons: [] })
        useNotify.getState().push({ title: "Stremio", body: t("pages.sources.stremio.signedIn", { who: login.email }) })
      } catch (e) { if (live) { setBusy(false); setErr(explain(e, "Add source")) } }
    }
    timer = window.setTimeout(tick, 3000)
    return () => { live = false; clearTimeout(timer) }
  }, [waiting, link, to])

  return (
    <div className="flex flex-col items-start gap-6">
      {waiting && <div className="flex flex-wrap items-center gap-6">
        <QrCode value={link.link} label={tr("pages.sources.stremio.scan")} className="size-52 shrink-0" />
        <div className="flex max-w-md flex-col gap-3">
          <p className="text-base text-muted-foreground md:text-xl">{tr("pages.sources.stremio.scan")}</p>
          <bdi dir="ltr" className="break-all text-2xl font-bold">{link.link.replace(/^https?:\/\//, "")}</bdi>
          <div className="flex items-center gap-3 text-base text-muted-foreground">{tr(busy ? "pages.sources.stremio.reading" : "pages.sources.stremio.waiting")}{spinner}</div>
        </div>
      </div>}
      {!link && !err && spinner}
      {old && !err && <p className="text-base text-muted-foreground md:text-xl">{tr("pages.sources.stremio.old")}</p>}
      {err && <p role="alert" className="text-base text-destructive md:text-xl">{err}</p>}
      <div data-nav-group className="flex flex-wrap gap-3">
        {waiting && !isTv && <Pill variant="primary" data-autofocus="" onClick={() => window.open(link.link, "_blank", "noopener")}><ExternalLink />{tr("pages.sources.stremio.open")}</Pill>}
        <Pill variant="ghost" data-autofocus={isTv || old || err ? "" : undefined} onClick={() => setN((x) => x + 1)}><RefreshCw />{tr("pages.sources.stremio.newCode")}</Pill>
        {!to && <Pill variant="ghost" onClick={linkForm}><Link2 />{tr("pages.sources.stremio.useLink")}</Pill>}
      </div>
    </div>
  )
}
