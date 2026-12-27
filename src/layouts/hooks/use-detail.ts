import { useEffect, useMemo, useState } from "react"
import { get, set } from "idb-keyval"
import { fmt, useT } from "@/lib/i18n"
import { normalizeCfg, useMeta, useSeasonMeta, useSimilar } from "@/lib/meta"
import { enrichEpisodes, withMissing } from "@/lib/meta/episodes"
import { streamInfo } from "@/lib/meta/facts-pure"
import { watchmodeAvail } from "@/lib/meta/watchmode"
import { cleanTitle } from "@/lib/meta/title"
import { explain } from "@/lib/net"
import { useCatalog } from "@/lib/catalog"
import { useRoute } from "@/lib/nav"
import { useApp, usePData } from "@/lib/store"
import { withMeta, type SourceMeta } from "@/lib/sources"
import { srcOfId } from "@/lib/merge-pure"
import { nextUp } from "@/lib/progress-pure"
import { fullArt } from "@/lib/art"
import { useOpen } from "@/components/tv/ui"
import { openMatch } from "@/components/tv/match"
import type { Avail, EpisodeMeta, Meta } from "@/lib/meta/types"
import type { Episode, Item } from "@/lib/types"
import { plexDetail, plexScrobble, plexUnscrobble } from "@/lib/plex"
import { jellyfinDetail, jellyfinMarkPlayed, jellyfinMarkUnplayed } from "@/lib/jellyfin"
import { inLibrary, setInLibrary, stremioDetail, writeStremio } from "@/lib/stremio"
import { seriesInfo, vodInfo } from "@/lib/xtream"
import { logError, logQuiet } from "@/lib/errlog"

type Info = Record<string, string | number | undefined>
const DETAIL_FRESH = 60 * 60_000 // an Xtream title's info/episodes cached within the hour is shown without asking the panel again

/** Rating chips: merged provider ratings, else the Xtream/catalog rating. */
export type DetailRating = { source: string; value: string; votes?: string }

/**
 * Everything a Detail page needs; overrides only render.
 * Returns {
 *  item (undefined = not in catalog; the item of the route id, used for favorites), selected (the Item that plays / whose info is shown; = item until selectSource),
 *  alternatives: { item, source }[] (primary + alts, priority order; one entry = only one source), selectSource(item) (switch source: reloads its info/episodes), isSeries, meta (merged TMDB/OMDb/Xtream or null), loading (metadata still loading), error,
 *  logo (TMDB title art url|undefined; most are white: show on dark backgrounds), awards (OMDb line|undefined),
 *  title (heading: the matched TMDB title after a manual match, else the catalog name), plot, chips (year/runtime strings), genres (<=4), ratings, poster (Item whose logo falls back to meta poster; the metadata poster wins when there is one), backdrop (url|undefined),
 *  cast (meta.cast), directors, castText (raw Xtream cast string), crew (tappable people with a localised role: creators, directors, writers, producers...; falls back to the director names),
 *  tagline, original (original title when it differs), status (localised), next ({air,s,e}|undefined: next episode to air), languages / countries (ISO codes), studios, stream (StreamFacts of the SELECTED source: res, video, audio, ch, box, size bytes, added epoch s, langs),
 *  episodes (the selected season's gaps filled from TMDB: generic titles, stills, plots; after a manual match TMDB replaces them), epMeta(e) (TMDB air date/rating/guests/crew of an episode of the selected season), epInfo(e) (an episode's details dialog), playEp(e, fromStart?), toggleEpWatched(e), markItems(items, seen) (single items, server too), seasons (numbers), season (selected, null = none), setSeason, shown (episodes of the season),
 *  progress(x) -> {pos,dur,t}|undefined, pct(x) -> 0..100, watched(x), epLabel(e) -> "E3  ·  45m  ·  Watched",
 *  resumeIdx, resumeLabel (localised "Resume"|"Play"), resuming (true = Resume; compare this, not the label), ratingName(source) (localises the generic "Rating" source name), canPlay (false while a show has no episodes yet; never disable the main button on it, playMain waits), play(queue|null, index) -> opens the player, playMain() (resume/play button; before a show's episodes load it sets `waiting` and plays once they arrive),
 *  trailer ({key,name}|undefined, TMDB/YouTube), trailers (all of them: trailers, teasers, featurettes), trailerLoading,
 *  avail (Avail[]: where to watch in the Watchmode region, [] when the provider is off / keyless / has nothing; looked up once the metadata has its ids), availLoading,
 *  library ({ on, toggle() } for a Stremio title of a signed-in account, else null; also an entry of marks with `library`), fav, toggleFav(), similar: Item[], open(item) (PIN-aware, live -> player), openCategory(), openGenre(g), openPerson(castMember), back()
 * }
 */
export function useDetail(id: string) {
  const t = useT()
  const item = useCatalog((s) => s.byId.get(id))
  const primary = useCatalog((s) => s.primaryOf.get(id)) ?? item // the deduped card (carries alts)
  const sources = useApp((s) => s.sources)
  const [pickId, setPickId] = useState<string | undefined>()
  useEffect(() => setPickId(undefined), [id])
  const alternatives = useMemo(() => {
    const out: { item: Item; source: SourceMeta }[] = []
    for (const i of primary ? [primary, ...(primary.alts ?? [])] : []) {
      const s = sources.find((x) => x.id === srcOfId(i.id))
      if (s) out.push({ item: i, source: withMeta(s) })
    }
    return out
  }, [primary, sources])
  const selected = alternatives.find((a) => a.item.id === pickId)?.item ?? item
  const src = selected && sources.find((x) => x.id === srcOfId(selected.id))
  const selId = selected?.id
  const proxy = useApp((s) => s.settings.proxy)
  const toggleFavStore = useApp((s) => s.toggleFav)
  const d = usePData()
  const go = useRoute((s) => s.go)
  const back = useRoute((s) => s.back)
  const [info, setInfo] = useState<Info>({})
  const [rawEps, setEps] = useState<Episode[]>([])
  const [seasonPick, setSeason] = useState<number | null>(null)
  const [base, setBase] = useState<Partial<Meta> | undefined>() // Plex/Jellyfin: server data merged first
  const [error, setErr] = useState("")
  const [loaded, setLoaded] = useState(false) // Xtream info fetched (or not applicable): metadata providers can start
  const open = useOpen()
  const [, setAsked] = useState(0)

  // the source's detail (Xtream series/VOD info, Plex/Jellyfin/Stremio item + episodes), stale-while-revalidate: the copy cached on this device
  // (`det:<item id>`) paints at once and lets the metadata lookup start (it waits for this, and its cache key needs the panel's TMDB id),
  // then the provider is asked anyway; its answer replaces the cached one only when something changed (a new episode), so nothing redraws for nothing
  useEffect(() => {
    if (!selected) return
    setBase(undefined); setInfo({}); setEps([]); setSeason(null); setErr("")
    if (!src || src.type === "m3u" || !selected.sid) return setLoaded(true)
    let live = true, shown = ""
    type Got = { info: Info; meta?: Partial<Meta>; episodes: Episode[] }
    const apply = (r: Got) => {
      const sig = JSON.stringify(r)
      if (!live || sig === shown) return
      shown = sig
      setInfo(r.info); setBase(r.meta); setEps(r.episodes)
      setSeason((s) => (s != null && r.episodes.some((e) => e.season === s) ? s : r.episodes[0]?.season ?? null)) // keep the season the user picked
      setLoaded(true)
    }
    const key = `det:${selected.id}`
    const xtream = src.type === "xtream"
    const fetchIt = () => {
      if (!live) return
      const run: Promise<Got> = src.type === "plex" || src.type === "jellyfin"
        ? (src.type === "plex" ? plexDetail : jellyfinDetail)(src, proxy, selected).then((r) => ({ info: r.info as Info, meta: r.meta, episodes: r.episodes }))
        : src.type === "stremio"
        ? stremioDetail(src, selected).finally(() => { if (live) setAsked((n) => n + 1) }) // the account's library state is read with it
        : selected.kind === "series"
        ? seriesInfo(src, proxy, selected).then((r) => ({ info: r.info, episodes: r.episodes }))
        : vodInfo(src, proxy, selected.sid!).then((r) => ({ info: r, episodes: [] }))
      run.then((r) => { apply(r); void set(key, { at: Date.now(), v: r }).catch(logQuiet("Cache title details", "storage")) })
        .catch((e) => { if (live && !shown) setErr(explain(e, selected.name)); else logError(e, { level: "warn", ctx: "Refresh title details", data: { title: selected.name } }) }) // the cached copy on screen: a failed refresh stays quiet
        .finally(() => live && setLoaded(true))
    }
    void get<{ at: number; v: Got }>(key).then((c) => {
      if (c && !shown) apply(c.v) // never over a fresher answer
      // an Xtream copy younger than DETAIL_FRESH is not asked again (panels rate-limit player_api.php per IP, and every back-and-forth
      // between a show and its episodes reopened Detail); a media server is always asked (watched state lives there)
      if (!(xtream && c && Date.now() - c.at < DETAIL_FRESH)) fetchIt()
    }, fetchIt) // no IndexedDB (private mode): just ask
    return () => { live = false }
  }, [selId, src, proxy]) // eslint-disable-line react-hooks/exhaustive-deps

  const metaIdentity = primary ? `${primary.kind}:${srcOfId(primary.id)}:${primary.id}` : id
  const { meta, loading, matched, online, refresh: refreshMeta, rev } = useMeta(selected, info, loaded, base, metaIdentity)
  const similar = useSimilar(item, meta)
  const lastSeason = Math.max(-1, ...rawEps.map((e) => e.season))
  const newSeasons = useMemo(() => (meta?.seasons ?? []).filter((n) => n > lastSeason), [meta, lastSeason]) // the provider's seasons after the panel's last (a panel numbering seasons its own way gets none)
  const season = seasonPick ?? (rawEps.length ? null : newSeasons[0] ?? null) // a show the panel has no episodes of yet: the provider's first season
  const seasonMeta = useSeasonMeta(item?.kind === "series" ? meta?.ids.tmdb : undefined, season, rev)
  const seriesName = useMemo(() => (item ? cleanTitle(item.srcName ?? item.name).title : ""), [item]) // panel episode names repeat the panel's series name
  const episodes = useMemo(() => enrichEpisodes(rawEps, season, seasonMeta, seriesName, item?.logo, !!matched) // matched by hand: TMDB episode names/stills/plots win
    .map((e) => (e.item.epTitle === e.title ? e : { ...e, item: { ...e.item, epTitle: e.title } })), [rawEps, season, seasonMeta, seriesName, item?.logo, matched]) // the player shows the episode title
  const listed = useMemo(() => withMissing(episodes, season, seasonMeta, item), [episodes, season, seasonMeta, item]) // + the season's episodes not on the source yet (shown, not playable)
  const seasons = useMemo(() => [...new Set([...episodes.map((e) => e.season), ...newSeasons])], [episodes, newSeasons])
  const isSeries = item?.kind === "series"
  const progress = (x: { id: string }) => d.progress[x.id]
  const pct = (x: { id: string }) => { const q = progress(x); return q ? Math.round((q.pos / q.dur) * 100) : 0 }
  const watched = (x: { id: string }) => !!progress(x) && progress(x).pos / progress(x).dur > 0.95
  // resume: the last-touched episode if unfinished, otherwise the one after it
  const resumeIdx = isSeries ? nextUp(episodes, d.progress) : 0
  // the season you are in (the resume episode's) is the one open: at first, and when you played on into another; a season picked meanwhile stays
  const inSeason = isSeries ? episodes[resumeIdx]?.season : undefined
  useEffect(() => { if (inSeason != null) setSeason(inSeason) }, [selId, inSeason])
  // where the player resumes an item (same rule as player/use-tracking): unfinished local progress, else the server's offset; 0 = from the start
  const resumeOf = (x?: Item) => { const q = x && progress(x); return q && q.pos > 30 && q.pos / q.dur < 0.95 ? q.pos : !q && x?.resume && x.resume > 30 ? x.resume : 0 }
  const play = (queue: Episode[] | null, i: number, fromStart?: boolean) => selected && go("player", { queue: queue ? queue.map((e) => e.item) : [selected], index: i, start: fromStart || undefined })
  const dur = (d?: string | number) => (typeof d === "number" ? fmt.duration(d) : d)
  const text = (k: string) => (!matched && info[k] ? String(info[k]) : "") // matched by hand: the panel said something else, its text is not shown
  const named = (prefix: string, raw: string) => { const k = `gtv.${prefix}.${raw.toLowerCase().replace(/\W+/g, "-")}`; const v = t(k); return v === k ? raw : v } // localised when a key exists, else TMDB's English
  const crew = (meta?.crew?.length ? meta.crew : (meta?.directors ?? []).map((name) => ({ name, role: isSeries ? "Creator" : "Director" }))).map((c) => ({ ...c, role: c.role?.split(", ").map((r) => named("role", r)).join(", ") }))
  const plot = meta?.plot || text("plot") || text("description") || item?.plot
  const releaseDate = text("releasedate") || text("releaseDate") || text("PremiereDate")
  const chips = [meta?.year || releaseDate.slice(0, 4) || text("year"), dur(meta?.runtime) || text("duration"), meta?.cert].filter(Boolean) as string[]
  const genres = (meta?.genres.length ? meta.genres : text("genre").split(/\s*[,/]\s*/)).filter(Boolean).slice(0, 4)
  const ratings: DetailRating[] = meta?.ratings.length ? meta.ratings : [text("rating") || item?.rating].filter(Boolean).map((v) => ({ source: "Rating", value: String(v), votes: undefined }))
  const poster = item && ({ ...item, logo: item.mposter ? item.logo : meta?.poster || item.logo } as Item) // identified or matched: the metadata poster replaces the panel's (Plex/Jellyfin: their own art is already in meta)
  const metaCfg = useApp((s) => s.settings.meta)
  const canMatch = useMemo(() => normalizeCfg(metaCfg).some((c) => c.id === "tmdb" && c.enabled && !!c.key), [metaCfg]) // manual match needs a TMDB key
  // where to watch (Watchmode): only with the provider on and a key, once the metadata is in (it brings the IMDb / TMDB id, so no name search), cached 2 days apart from Meta
  const wm = useMemo(() => normalizeCfg(metaCfg).find((c) => c.id === "watchmode" && c.enabled && !!c.key?.trim()), [metaCfg])
  const [avail, setAvail] = useState<Avail[]>([])
  const [availLoading, setAvailLoading] = useState(false)
  const availTitle = item && item.kind !== "live" && meta ? cleanTitle(item.srcName ?? item.name) : undefined
  const availIdent = availTitle && wm ? [item!.kind, meta!.ids.imdb, meta!.ids.tmdb, availTitle.title, meta!.year || availTitle.year, wm.key, wm.region].join("\n") : ""
  useEffect(() => {
    setAvail([])
    if (!availIdent || !wm || !availTitle) return setAvailLoading(false)
    let live = true
    setAvailLoading(true)
    void watchmodeAvail({ kind: item!.kind === "series" ? "series" : "movie", imdb: meta!.ids.imdb, tmdb: meta!.ids.tmdb, title: availTitle.title, year: meta!.year || availTitle.year }, wm)
      .then((r) => live && setAvail(r))
      .finally(() => live && setAvailLoading(false))
    return () => { live = false }
  }, [availIdent]) // eslint-disable-line react-hooks/exhaustive-deps
  const markSeen = useApp((s) => s.markSeen)
  const targets = isSeries ? [...episodes.map((e) => e.item), ...(item ? [item] : [])] : selected ? [selected] : []
  // Plex/Jellyfin: tell the server too. A series is one call on the series item (the server cascades to its episodes).
  // Stremio: the account, where the series item stands for all of its episodes as well.
  const markAll = (seen: boolean) => {
    markSeen(targets, seen)
    if (!selected?.sid || !src) return
    if (src.type === "plex") (seen ? plexScrobble : plexUnscrobble)(src, selected)
    else if (src.type === "jellyfin") (seen ? jellyfinMarkPlayed : jellyfinMarkUnplayed)(src, selected)
    else if (src.type === "stremio") writeStremio(src, (x) => x.markWatched([selected], seen))
  }
  /** mark single items (an episode) watched/unwatched, on the Plex/Jellyfin server or Stremio account too */
  const markItems = (items: Item[], seen: boolean) => {
    markSeen(items, seen)
    if (src?.type === "stremio") writeStremio(src, (x) => x.markWatched(items, seen))
    if (src?.type === "plex" || src?.type === "jellyfin") for (const i of items) if (i.sid) (src.type === "plex" ? (seen ? plexScrobble : plexUnscrobble) : seen ? jellyfinMarkPlayed : jellyfinMarkUnplayed)(src, i)
  }
  // Remove from Continue: only what is in progress (a series: its unfinished episodes + the series entry), never the watched ones
  const removeContinue = () => {
    const part = (x: { id: string }) => { const q = progress(x); return !!q && q.pos > 0 && q.pos / q.dur < 0.95 }
    const eps = isSeries ? episodes.map((e) => e.item).filter(part) : selected ? [selected] : []
    markSeen([...eps, ...(isSeries && item ? [item] : [])], false)
    if (src?.type === "plex" || src?.type === "jellyfin") for (const e of eps) if (e.sid) (src.type === "plex" ? plexUnscrobble : jellyfinMarkUnplayed)(src, e)
  }
  // Stremio's library, apart from favorites; null where the title has none
  const kept = src?.type === "stremio" && selected ? inLibrary(selected) : null
  const library = kept === null || !selected ? null : { on: kept, toggle: () => setInLibrary(selected, !kept, () => setAsked((n) => n + 1)) }
  // what of a show can be marked at once: the episode it goes on with, the season shown, all of it
  const inShown = episodes.filter((e) => e.season === season)
  const marking: { of: string; items: Item[]; vars: Record<string, string | number> }[] = !isSeries || !episodes.length ? [] : [
    { of: "Ep", items: [episodes[resumeIdx].item], vars: { code: t("hooks.detail.code", { s: episodes[resumeIdx].season, e: episodes[resumeIdx].num }) } },
    ...(inShown.length && inShown.length < episodes.length ? [{ of: "Season", items: inShown.map((e) => e.item), vars: { n: season! } }] : []),
    { of: "Show", items: episodes.map((e) => e.item), vars: {} },
  ]
  const markings = marking.map(({ of, items, vars }) => {
    const seen = !items.every(watched) // what pressing it makes them
    return { label: t(`hooks.detail.${seen ? "mark" : "unmark"}${of}`, vars), seen, run: () => (of === "Show" ? markAll(seen) : markItems(items, seen)) }
  })
  const today = new Date().toISOString().slice(0, 10)
  /** a `missing` episode's state: "Airs 30 Oct 2026" / "Not aired yet" (no date) / "Not available yet" (aired, the source lacks it) */
  const missingLabel = (e: Episode) => { const air = epMeta(e)?.air; return !air ? t("hooks.detail.notAired") : air > today ? t("hooks.detail.airs", { date: fmt.date(new Date(`${air}T12:00:00`), { year: "numeric", month: "short", day: "numeric" }) }) : t("hooks.detail.notYet") }
  const epMeta = (e: Episode): EpisodeMeta | undefined => (e.season === season ? seasonMeta?.find((x) => x.num === e.num) : undefined)
  const allWatched = isSeries ? episodes.length > 0 && episodes.every((e) => watched(e.item)) : !!selected && watched(selected)
  const p = selected && progress(selected)
  // a show's own entry (written with every episode) is known before its episodes load, so the button says Resume from the first paint; pos 0 = removed from Continue watching
  const sp = isSeries && item ? progress(item) : undefined
  const hasProgress = isSeries ? (!!sp && sp.pos > 0) || episodes.some((e) => progress(e.item)) : !!p && p.pos > 30
  // Play pressed before a show's episodes arrived: start it as soon as they do (the button is never disabled while loading)
  const [waiting, setWaiting] = useState(false)
  useEffect(() => setWaiting(false), [selId])
  useEffect(() => {
    if (!waiting) return
    if (episodes.length) { setWaiting(false); play(episodes, resumeIdx) }
    else if (loaded || error) setWaiting(false) // nothing to play after all
  }, [waiting, episodes, loaded, error]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    logo: meta?.logo, awards: meta?.awards, releaseDate, markItems,
    epMeta,
    /** one episode for its details dialog: code ("S1 · E3"), air (long date|""), runtime, rating (TMDB), plot, still, guests / directors / writers, pct, watched, resumeAt, prev / next (across seasons) */
    epInfo: (e: Episode) => {
      const m = epMeta(e), i = listed.findIndex((x) => x.id === e.id)
      return {
        code: t("pages.episode.code", { s: e.season, e: e.num }),
        air: m?.air ? fmt.date(new Date(`${m.air}T12:00:00`), { year: "numeric", month: "long", day: "numeric" }) : "",
        runtime: dur(e.dur) || "", rating: m?.rating, plot: e.item.plot || m?.plot, still: e.item.logo,
        guests: m?.guests ?? [], directors: m?.directors ?? [], writers: m?.writers ?? [],
        pct: pct(e.item), watched: watched(e.item), resumeAt: resumeOf(e.item),
        prev: i > 0 ? listed[i - 1] : undefined, next: i >= 0 ? listed[i + 1] : undefined,
      }
    },
    /** play an episode (the rest of the list follows in the player queue) */
    playEp: (e: Episode, fromStart?: boolean) => !e.missing && play(episodes, Math.max(0, episodes.findIndex((x) => x.id === e.id)), fromStart),
    toggleEpWatched: (e: Episode) => !e.missing && markItems([e.item], !watched(e.item)),
    item, selected, title: (matched && meta?.title) || item?.name || "", alternatives, selectSource: (i: Item) => setPickId(i.id), isSeries, meta, loading, error, plot, chips, genres, ratings, poster, backdrop: meta?.backdrop || item?.logo,
    backdrops: [...new Set([fullArt(meta?.backdrop) || item?.logo, ...(meta?.backdrops ?? []).map(fullArt)].filter((x): x is string => !!x))].slice(0, 6),
    cast: meta?.cast ?? [], directors: meta?.directors ?? [], castText: text("cast"), crew,
    tagline: meta?.tagline, original: meta?.original, status: meta?.status ? named("status", meta.status) : undefined, next: meta?.next, languages: meta?.languages ?? [], countries: meta?.countries ?? [], studios: meta?.studios ?? [],
    stream: streamInfo(info),
    episodes, seasons, season, setSeason, shown: listed.filter((e) => e.season === season), missingLabel,
    progress, pct, watched,
    epDur: dur,
    epLabel: (e: Episode) => [t("hooks.detail.ep", { n: e.num }), dur(e.dur), e.missing ? missingLabel(e) : watched(e.item) ? t("hooks.detail.watched") : ""].filter(Boolean).join("  ·  "),
    resumeIdx, resumeLabel: t(hasProgress ? "hooks.detail.resume" : "hooks.detail.play"), resuming: hasProgress, ratingName: (s: string) => (s === "Rating" ? t("hooks.detail.rating") : s), canPlay: !isSeries || episodes.length > 0, play,
    playMain: (fromStart?: boolean) => (isSeries ? (episodes.length ? play(episodes, resumeIdx, fromStart) : setWaiting(true)) : play(null, 0, fromStart)),
    /** Play was pressed while the episodes are still loading: show it busy; it starts once they arrive */
    waiting,
    /** where the main button resumes (seconds; 0 = nothing to resume): the Detail page then offers Resume / Play from beginning */
    resumeAt: resumeOf(isSeries ? episodes[resumeIdx]?.item : selected), resumeOf,
    /** watch-state buttons: [Mark watched | Mark unwatched], while something is in progress [Remove from Continue watching], with a TMDB key [Match metadata], with an online provider [Refresh metadata]; shown in the layout's overflow menu */
    marks: [
      { label: t(allWatched ? "hooks.detail.markUnwatched" : "hooks.detail.markWatched"), run: () => markAll(!allWatched) },
      ...(hasProgress && !allWatched ? [{ label: t("hooks.detail.removeContinue"), run: removeContinue }] : []),
      ...(library ? [{ label: t(library.on ? "source.stremio.removeLibrary" : "source.stremio.addLibrary"), run: library.toggle, library: true }] : []),
      ...(canMatch && selected ? [{ label: t("hooks.detail.match"), run: () => openMatch(selected) }] : []),
      ...(online ? [{ label: t("hooks.detail.refreshMeta"), run: () => void refreshMeta() }] : []), // cached for 30 days; this fetches now
    ],
    allWatched, toggleWatched: () => markAll(!allWatched), // the same action as marks[0], for a dedicated button
    /** a show's: { label, seen (it marks them watched; false = unwatched), run }[] for the episode it goes on with, the season shown (when there are several), the whole show; [] for a movie or before the episodes load */
    markings,
    library,
    fav: !!item && d.favs.includes(item.id), toggleFav: () => item && toggleFavStore(item.id),
    avail, availLoading,
    trailers: meta?.trailers ?? [],
    trailer: meta?.trailers?.[0] ? { key: meta.trailers[0].key, name: meta.trailers[0].name } : undefined, trailerLoading: loading,
    similar, open: (i: Item) => open(i),
    openCategory: () => item && go("category", { id: `${item.kind}|${item.group}` }),
    openGenre: (g: string) => item && go("genre", { id: `${item.kind}|${g}` }),
    openPerson: (c: { id?: string; name: string }) => go("person", { id: c.id, name: c.name }),
    back,
  }
}
