import { useEffect, useRef, useState, type TouchEvent } from "react"
import { ChevronLeft, ChevronRight, Folder, Music, Pause, Play, Shuffle, X } from "lucide-react"
import { Pill, RoundButton } from "@/components/gtv"
import { Empty, Shell } from "@/components/tv/ui"
import { useMediaLibraries } from "@/layouts/hooks/use-media"
import { isTv } from "@/lib/device"
import { fmt, useLang, useT } from "@/lib/i18n"
import { playTracks, useMusic } from "@/lib/music-player"
import { openAll, shuffled, type Media, type MediaItem, type MediaShelf } from "@/lib/music-photos"
import { explain } from "@/lib/net"
import { useBackStep, useRoute, KEY } from "@/lib/nav"
import { cn } from "@/lib/utils"

/** How long a slideshow stays on a photo. */
const SLIDE_MS = 6000

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`

/** The Music and Photos pages: the libraries of a tab, or (with `item`) an artist, an album or a photo folder. */
export default function MediaPage({ kind, item }: { kind: Media; item?: MediaItem }) {
  const t = useT()
  const go = useRoute((s) => s.go)
  const libs = useMediaLibraries()
  const targets = item ? [item] : libs.filter((l) => l.media === kind)
  const key = targets.map((x) => x.id).join()
  const [got, setGot] = useState<{ shelves?: MediaShelf[]; error?: string }>({})
  const [tries, setTries] = useState(0)
  const [view, setView] = useState<{ photos: MediaItem[]; index: number }>()
  useEffect(() => {
    let on = true
    setGot({})
    if (targets.length) openAll(targets).then((shelves) => on && setGot({ shelves }), (e) => on && setGot({ error: explain(e) }))
    return () => { on = false }
  }, [key, tries]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = (i: MediaItem, beside: MediaItem[]) => {
    if (i.kind === "photo") {
      const photos = beside.filter((x) => x.kind === "photo")
      setView({ photos, index: photos.indexOf(i) })
    } else if (i.kind === "track") playTracks(beside, beside.indexOf(i))
    else go(kind, { item: i })
  }

  const name = item?.title ?? t(kind === "music" ? "nav.music" : "nav.photos")
  const shelves = got.shelves
  const empty = !targets.length || (shelves && shelves.every((s) => !s.items.length))
  return (
    <Shell page={kind} title={name} sub={!!item}>
      <div data-vscroll className="h-full overflow-y-auto pb-8">
        {item?.kind === "album" ? null : <h2 dir="auto" className="mb-4 px-1 text-3xl font-medium tracking-tight">{name}</h2>}
        {got.error ? (
          <div className="flex flex-col items-start gap-4 px-1">
            <p className="text-muted-foreground">{got.error}</p>
            <Pill variant="primary" onClick={() => setTries((n) => n + 1)}>{t("common.retry")}</Pill>
          </div>
        ) : empty ? <Empty>{t("media.empty")}</Empty>
          : !shelves ? <Empty>{t("common.loading")}</Empty>
          : item?.kind === "album" ? <Album album={item} tracks={shelves[0].items} />
          : shelves.map((s, n) => <Shelf key={n} shelf={s} rail={shelves.length > 1} open={open} />)}
      </div>
      {view && <Viewer photos={view.photos} start={view.index} close={() => setView(undefined)} />}
    </Shell>
  )
}

function Shelf({ shelf, rail, open }: { shelf: MediaShelf; rail: boolean; open: (i: MediaItem, beside: MediaItem[]) => void }) {
  const t = useT()
  const title = shelf.key === "items" ? shelf.title : t(`media.${shelf.key}`)
  const full = shelf.lib && shelf.lib !== title ? `${title} · ${shelf.lib}` : title
  return (
    <section className="mb-6">
      {(rail || shelf.key !== "items") && <h3 dir="auto" className="mb-2 px-1 text-xl font-medium">{full}</h3>}
      <div data-nav-group={rail ? "" : undefined} className={rail ? "rail" : "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-4 p-1"}>
        {shelf.items.map((i) => <Card key={i.id} item={i} className={rail ? "w-36 shrink-0 md:w-44" : ""} onOpen={() => open(i, shelf.items)} />)}
      </div>
    </section>
  )
}

function Card({ item, className, onOpen }: { item: MediaItem; className: string; onOpen: () => void }) {
  const Icon = item.kind === "folder" ? Folder : Music
  return (
    <button type="button" data-nav onClick={onOpen} aria-label={item.title} className={cn("min-w-0 rounded-2xl text-start", className)}>
      <div className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-surface-2">
        {item.art ? <img src={item.art} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <Icon aria-hidden className="size-10 opacity-40" />}
      </div>
      {/* a photo's file name says nothing */}
      {item.kind !== "photo" && (
        <div className="px-1 pt-2">
          <div dir="auto" className="truncate text-base font-medium">{item.title}</div>
          {item.sub && <div dir="auto" className="truncate text-sm text-muted-foreground">{item.sub}</div>}
        </div>
      )}
    </button>
  )
}

function Album({ album, tracks }: { album: MediaItem; tracks: MediaItem[] }) {
  const t = useT()
  const on = useMusic((s) => s.queue[s.index]?.id)
  const total = tracks.reduce((sum, x) => sum + (x.dur ?? 0), 0)
  return (
    <div className="flex flex-col gap-8 px-1 md:flex-row md:items-start">
      <div className="w-full max-w-72 shrink-0">
        <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-surface-2">
          {album.art ? <img src={album.art} alt="" className="size-full object-cover" /> : <Music aria-hidden className="size-16 opacity-40" />}
        </div>
        <h2 dir="auto" className="mt-4 text-2xl font-medium">{album.title}</h2>
        {album.sub && <div dir="auto" className="text-muted-foreground">{album.sub}</div>}
        <div className="text-sm text-muted-foreground">{fmt.plural("media.tracks", tracks.length)}{total > 0 && ` · ${fmt.duration(total)}`}</div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Pill variant="primary" data-autofocus="" onClick={() => playTracks(tracks, 0)}><Play aria-hidden />{t("media.playAll")}</Pill>
          <Pill onClick={() => playTracks(shuffled(tracks), 0)}><Shuffle aria-hidden />{t("media.shuffle")}</Pill>
        </div>
      </div>
      <ol className="min-w-0 flex-1 p-1">
        {tracks.map((x, n) => (
          <li key={x.id}>
            <button type="button" data-nav data-row onClick={() => playTracks(tracks, n)} aria-current={x.id === on ? "true" : undefined} className="flex min-h-12 w-full items-center gap-4 rounded-2xl px-4 text-start aria-[current]:font-semibold">
              <span className="w-8 shrink-0 text-muted-foreground tabular-nums">{x.id === on ? <Music aria-hidden className="size-4 text-accent-blue" /> : x.num}</span>
              <span dir="auto" className="min-w-0 flex-1 truncate">{x.title}</span>
              {!!x.dur && <span dir="ltr" className="shrink-0 text-sm text-muted-foreground tabular-nums">{clock(x.dur)}</span>}
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** One photo over the whole screen: the arrows go through its album, OK runs them as a slideshow. */
function Viewer({ photos, start, close }: { photos: MediaItem[]; start: number; close: () => void }) {
  const t = useT()
  const { isRtl } = useLang()
  const [index, setIndex] = useState(start)
  const [play, setPlay] = useState(false)
  const [ready, setReady] = useState(false)
  const swipe = useRef<number | null>(null)
  const count = photos.length
  const step = (by: number) => { setReady(false); setIndex((i) => (i + by + count) % count) }
  const photo = photos[index]
  useBackStep(true, close)
  // a slide's time starts when the photo can be seen
  useEffect(() => {
    if (!play || !ready || count < 2) return
    const timer = window.setTimeout(() => step(1), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [play, ready, index]) // eslint-disable-line react-hooks/exhaustive-deps
  // the next one is fetched while this one is looked at
  useEffect(() => { const next = photos[(index + 1) % count]?.full; if (next) new Image().src = next }, [photos, index, count])
  // before the app's own D-pad handling: here the arrows change the photo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const left = e.keyCode === KEY.left, right = e.keyCode === KEY.right
      const forward = e.keyCode === KEY.ff || (isRtl ? left : right)
      const back = e.keyCode === KEY.rw || (isRtl ? right : left)
      const toggle = e.keyCode === KEY.enter || e.keyCode === 32 || e.keyCode === KEY.play || e.keyCode === KEY.pause
      if (!forward && !back && !toggle && e.keyCode !== KEY.up && e.keyCode !== KEY.down) return
      // with a keyboard, Enter on one of the buttons presses it
      if (!isTv && (e.keyCode === KEY.enter || e.keyCode === 32) && (e.target as HTMLElement).closest("button")) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (forward) step(1)
      else if (back) step(-1)
      else if (toggle && !e.repeat) setPlay((p) => !p)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [count, isRtl]) // eslint-disable-line react-hooks/exhaustive-deps
  const touchStart = (e: TouchEvent) => { swipe.current = e.touches[0].clientX }
  const touchEnd = (e: TouchEvent) => {
    const from = swipe.current
    swipe.current = null
    const moved = from === null ? 0 : e.changedTouches[0].clientX - from
    if (Math.abs(moved) > 40) step((moved < 0) !== isRtl ? 1 : -1)
  }
  return (
    <div data-modal data-slideshow={play ? "" : undefined} role="dialog" aria-label={photo.title} className="m-fade fixed inset-0 z-50 bg-black text-white" onTouchStart={touchStart} onTouchEnd={touchEnd}>
      {photo.full && <img key={photo.id} src={photo.full} alt={photo.title} onLoad={() => setReady(true)} onError={() => setReady(true)} className="absolute inset-0 size-full object-contain" />}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/80 to-transparent p-4 pt-12">
        <div dir="auto" className="min-w-0 flex-1 truncate">{photo.title}</div>
        <div dir="ltr" className="tabular-nums">{index + 1} / {count}</div>
        <RoundButton label={t("media.previous")} onClick={() => step(-1)}><ChevronLeft className="rtl:rotate-180" /></RoundButton>
        <RoundButton label={t(play ? "media.pause" : "media.slideshow")} onClick={() => setPlay((p) => !p)}>{play ? <Pause /> : <Play />}</RoundButton>
        <RoundButton label={t("media.next")} onClick={() => step(1)}><ChevronRight className="rtl:rotate-180" /></RoundButton>
        <RoundButton label={t("common.close")} onClick={close}><X /></RoundButton>
      </div>
    </div>
  )
}
