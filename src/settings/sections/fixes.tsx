import { ChevronDown, CircleCheck, Clock, ImageOff, RotateCcw, SearchX, Sparkles, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Pill, Segmented } from "../controls"
import { FixFile } from "../fix-file"
import { Glide } from "@/components/tv/glide"
import { Logo } from "@/components/tv/ui"
import { Art } from "@/components/gtv"
import { openLogoMatch, openMatch } from "@/components/tv/match"
import { logoState, useCatalog } from "@/lib/catalog"
import { autoPick, failedKey, logoFixes, metaFixes, newestMetaFixes } from "@/lib/fixes-pure"
import { fmt, useT } from "@/lib/i18n"
import { useLayoutId } from "@/layouts"
import { useRoute } from "@/lib/nav"
import { loadLogoIndex } from "@/lib/logos"
import type { LogoIndex } from "@/lib/logos-pure"
import { normalizeCfg } from "@/lib/meta"
import { paced } from "@/lib/pace"
import { tmdbSearch } from "@/lib/meta/providers"
import { matchKeyOf } from "@/lib/meta/title"
import { retryTitles } from "@/lib/meta/queue"
import { allLookups, emptyLookups } from "@/lib/meta/cache"
import { useApp, useProfile } from "@/lib/store"
import { srcOfId } from "@/lib/merge-pure"
import type { Item, MetaMatch } from "@/lib/types"

type Tab = "noLogo" | "guessed" | "meta" | "unchecked"
const PAGE = 40
/** The tabs in the TV app's order (tv/crates/leen/src/screens/metadata.rs, `FixMatches`). */
const TABS = [["noLogo", ImageOff], ["guessed", Sparkles], ["meta", SearchX], ["unchecked", Clock]] as const

/** Channels without a logo (or with one guessed by name) and titles without metadata, each fixed with the Match logo / Match metadata modal. */
export default function FixesSection() {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const sources = useApp((s) => s.sources)
  const byKind = useCatalog((s) => s.byKind) // re-run the lists when the catalog changes
  const profile = useProfile()
  const spot = useLayoutId() === "spotlight"
  const go = useRoute((s) => s.go)
  const status = useCatalog((s) => s.sources)
  const [ix, setIx] = useState<LogoIndex | null>() // undefined = still loading; null = it could not be read
  const [failed, setFailed] = useState(new Set<string>())
  const [looked, setLooked] = useState<Set<string> | undefined>()
  const [tab, setTab] = useState<Tab>("noLogo")
  const [shown, setShown] = useState(PAGE)
  const [auto, setAuto] = useState<{ done: number; total: number; fixed: number; wait?: boolean } | null>(null)
  const [autoRes, setAutoRes] = useState("")
  const stop = useRef(false)
  useEffect(() => { void loadLogoIndex().then(setIx) }, [])
  const reload = () => {
    const keys = (ks: string[]) => new Set(ks.map(failedKey).filter((k): k is string => !!k))
    void emptyLookups().then((ks) => setFailed(keys(ks)))
    void allLookups().then((ks) => setLooked(keys(ks)))
  }
  useEffect(reload, [])
  useEffect(() => () => { stop.current = true }, []) // leaving the section ends a run
  useEffect(() => setShown(PAGE), [tab])

  // a PIN-locked category stays out of these lists too
  const open = (i: Item) => !profile?.pin || !profile.locked.includes(`${i.kind}|${i.group}`)
  const logos = useMemo(() => {
    const st = logoState()
    const live = sources.filter((s) => s.enabled !== false).flatMap((s) => st.raw(s.id).filter((i) => i.kind === "live" && open(i)))
    return logoFixes(live, ix ?? null, settings.logoMatch)
  }, [byKind, ix, settings.logoMatch, sources, profile]) // eslint-disable-line react-hooks/exhaustive-deps
  // Plex / Jellyfin / Stremio titles carry their source's own metadata (poster, plot, cast): nothing to fix here, fix it on the server
  const metaAll = useMemo(() => {
    const server = new Set(sources.filter((x) => x.type === "plex" || x.type === "jellyfin" || x.type === "stremio").map((x) => x.id))
    return metaFixes([...byKind.movie, ...byKind.series].filter((i) => open(i) && !server.has(srcOfId(i.id))), failed, settings.metaMatch, looked)
  }, [byKind, failed, looked, settings.metaMatch, profile, sources]) // eslint-disable-line react-hooks/exhaustive-deps
  const metas = useMemo(() => metaAll.filter((m) => m.reason !== "unchecked"), [metaAll])
  const unchecked = useMemo(() => metaAll.filter((m) => m.reason === "unchecked"), [metaAll])
  const hasTmdb = !!normalizeCfg(settings.meta).find((c) => c.id === "tmdb")?.key

  const rows = tab === "meta" || tab === "unchecked"
    ? (tab === "meta" ? metas : unchecked).map((m) => ({ k: m.key, item: m.item, sub: [m.item.group, t(m.reason === "failed" ? "settings.fixes.failed" : m.reason === "unchecked" ? "settings.fixes.unchecked" : "settings.fixes.noPoster")], fix: hasTmdb ? () => openMatch(m.item) : () => go("detail", { id: m.item.id }) }))
    : logos.filter((l) => l.from === (tab === "noLogo" ? "none" : "db"))
      .map((l) => ({ k: l.key, item: { ...l.item, logo: l.logo, logoAlt: undefined }, sub: [l.item.group, l.copies > 1 ? t("settings.fixes.copies", { n: fmt.number(l.copies) }) : ""], fix: () => openLogoMatch(l.item) }))

  /** A TMDB search for each title nothing is known about; a clear single hit is saved as a match. In batches of 15 (3 at a time) with a pause between, and a longer back-off when TMDB pushes back. */
  const autoFix = async () => {
    const cfgs = normalizeCfg(useApp.getState().settings.meta)
    const tm = cfgs.find((c) => c.id === "tmdb" && c.enabled && c.key)
    if (!tm) return
    const items = newestMetaFixes(rows).map((r) => r.item)
    let pending: Record<string, MetaMatch> = {}
    const flush = () => {
      if (!Object.keys(pending).length) return
      const add = pending
      pending = {}
      setSettings({ metaMatch: { ...add, ...useApp.getState().settings.metaMatch } }) // a match you made meanwhile wins
    }
    stop.current = false
    setAutoRes("")
    let fixed = 0
    const done = await paced(items, async (item) => {
      const name = item.srcName ?? item.name
      const hit = autoPick(name, await tmdbSearch(item.kind === "series" ? "series" : "movie", name, tm))
      if (hit) { pending[matchKeyOf(item.kind, name)] = { id: hit.id, title: hit.title, year: hit.year, poster: hit.poster?.replace("/w185/", "/w500/"), backdrop: hit.backdrop }; fixed++ }
    }, { stop, onState: (n, wait) => setAuto({ done: n, total: items.length, fixed, wait }), onBatch: flush })
    flush()
    reload()
    setAuto(null)
    setAutoRes(t("settings.fixes.auto.done", { done: fmt.number(done), total: fmt.number(items.length), fixed: fmt.number(fixed) }))
  }
  /** Look up again what no provider knew (a title that only lacks a poster was found). */
  const again = async () => {
    const list = metas.filter((m) => m.reason === "failed" || settings.unmatched?.[m.key])
    setAutoRes(list.length ? t("settings.fixes.again.on", { n: fmt.number(list.length) }) : t("settings.fixes.again.none"))
    await retryTitles(list)
    reload()
  }
  const nNone = logos.filter((l) => l.from === "none").length
  const counts: Record<Tab, number> = { noLogo: nNone, guessed: logos.length - nNone, meta: metas.length, unchecked: unchecked.length }
  const pick = (k: Tab) => { if (k !== tab) setTab(k) }
  const errors = sources.filter((s) => s.enabled !== false && status[s.id]?.status === "error").slice(0, 2)
  const said = auto ? t(auto.wait ? "settings.fixes.auto.wait" : "settings.fixes.auto.running", { done: fmt.number(auto.done), total: fmt.number(auto.total), fixed: fmt.number(auto.fixed) }) : autoRes
  const desc = tab === "meta" || tab === "unchecked" ? `settings.fixes.${tab}.${hasTmdb ? "desc" : "noKey"}` : `settings.fixes.${tab}.desc`

  return (
    <div className="flex flex-col gap-4">
      <FixFile plain />
      {ix === undefined ? (
        <div role="status" className="flex items-center gap-4 py-6 text-muted-foreground"><div className="size-6 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />{t("settings.fixes.loading")}</div>
      ) : (<>
        {spot ? (
          <nav data-nav-group="memory" aria-label={t("settings.sec.fixes")} className="rail no-scrollbar sp-set-strip">
            <Glide />
            {TABS.map(([k, Icon]) => (
              <button key={k} type="button" data-nav data-pill aria-current={k === tab ? "page" : undefined} onFocus={() => pick(k)} onClick={() => pick(k)} className="sp-set-chip">
                <Icon aria-hidden className="size-4" />{t(`settings.fixes.tab.${k}`, { n: fmt.number(counts[k]) })}
              </button>
            ))}
          </nav>
        ) : <Segmented<Tab> label={t("settings.sec.fixes")} value={tab} onChange={setTab} options={TABS.map(([k]) => ({ value: k, label: t(`settings.fixes.tab.${k}`, { n: fmt.number(counts[k]) }) }))} />}
        <p className="text-sm text-muted-foreground">{t(desc)}</p>
        {tab === "meta" && (auto || rows.length > 0) && (
          <div className="m-fill flex flex-wrap items-center gap-3">
            {hasTmdb && (auto
              ? <Pill onClick={() => { stop.current = true }}><X />{t("settings.fixes.auto.stop")}</Pill>
              : <Pill onClick={() => void autoFix()}><Sparkles />{t("settings.fixes.auto")}</Pill>)}
            <Pill onClick={() => void again()}><RotateCcw />{t("settings.fixes.again")}</Pill>
            <span className="text-sm text-muted-foreground/70">{t(hasTmdb ? "settings.fixes.auto.desc" : "settings.fixes.again.desc")}</span>
          </div>
        )}
        {said && <p role="status" className="text-sm text-[#2f7a55] dark:text-[#5fbf8f]">{said}</p>}
        {errors.map((s) => <p key={s.id} role="alert" className="truncate text-sm text-destructive"><bdi>{s.name}</bdi>: {status[s.id].msg}</p>)}
        <div className="flex flex-col gap-2" data-nav-group>
          {!rows.length && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <CircleCheck aria-hidden className="size-10 text-muted-foreground" />
              <div className="text-lg font-medium">{t("settings.fixes.empty")}</div>
              <div className="text-sm text-muted-foreground">{t("settings.fixes.empty.desc")}</div>
            </div>
          )}
          {rows.slice(0, shown).map((r) => (
            <button key={r.k} type="button" data-nav data-pill onClick={r.fix} className="flex min-h-[4.2rem] items-center gap-4 rounded-[.9rem] bg-surface py-2 ps-3 pe-4 text-start">
              {r.item.kind === "live" ? <Logo item={r.item} className="h-[3.1rem] w-[5.5rem] shrink-0 rounded-lg bg-[#ebebe6] p-1" /> : <Art item={r.item} w={46} className="w-[2.3rem] shrink-0 rounded-md" />}
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-base font-medium">{r.item.srcName ?? r.item.name}</span>
                <span dir="auto" className="block truncate text-sm opacity-70">{r.sub.filter(Boolean).join("  ·  ")}</span>
              </span>
              <span className="shrink-0 rounded-full bg-foreground/10 px-4 py-1.5 text-sm font-medium">{t(r.item.kind !== "live" && !hasTmdb ? "settings.open" : "settings.fixes.fix")}</span>
            </button>
          ))}
          {rows.length > shown && <Pill className="self-start" onClick={() => setShown(shown + PAGE)}><ChevronDown />{t("settings.fixes.more", { n: fmt.number(rows.length - shown) })}</Pill>}
        </div>
      </>)}
    </div>
  )
}
