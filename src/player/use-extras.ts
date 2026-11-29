import { useEffect, useMemo, useRef, useState } from "react"
import { isTv } from "@/lib/device"
import { logError } from "@/lib/errlog"
import { HttpError } from "@/lib/net"
import { jellyfinExtras, jellyfinTrickplayUrl } from "@/lib/jellyfin"
import { plexBif, plexExtras } from "@/lib/plex"
import type { Item, Source } from "@/lib/types"
import { jellyfinSegments, jellyfinTrickplay, parseBif, plexMarkers, tileAt, type Marker, type Sheet } from "./features-pure"

/** A scrubber thumbnail: one tile of a sprite sheet (Jellyfin) or a whole JPEG (Plex BIF frame). */
export type Thumb = { url: string; w: number; h: number; x?: number; y?: number }
type Bif = { every: number; frames: [number, number][]; bytes: Uint8Array }
type State = { id: string; markers: Marker[]; sheet?: Sheet & { width: number }; bif?: Bif }
const NONE: Marker[] = [] // stable: useSkip re-subscribes when the list changes

/**
 * Per title, from a media server: skip markers (Plex intro/credits markers, Jellyfin media segments) and scrubber thumbnails
 * (Jellyfin trickplay sheets, Plex BIF index). Xtream / M3U have neither: no markers (the player falls back to the intro guess)
 * and no thumbnails. Everything here is optional: a failure leaves the player as it was.
 */
export function useExtras(item: Item, live: boolean, plex: Source | null, jf: Source | null) {
  const [st, setSt] = useState<State>({ id: "", markers: [] })
  useEffect(() => {
    if (live || (!plex && !jf)) return
    let on = true
    const id = item.id
    const put = (s: Omit<State, "id">) => { if (on) setSt((p) => ({ ...(p.id === id ? p : { markers: [] }), ...s, id })) }
    if (jf) {
      void jellyfinExtras(jf, item).then((r) => put({ markers: jellyfinSegments(r.segments), sheet: jellyfinTrickplay(r.item, item.sid ?? "", isTv ? 320 : 240) ?? undefined }),
        (e: unknown) => logError(e, { level: "warn", ctx: "Jellyfin player extras", data: { title: item.name } }))
    } else if (plex) {
      void plexExtras(plex, item).then(async (r) => {
        put({ markers: plexMarkers(r.markers) })
        if (!r.bif) return
        try {
          const bytes = await plexBif(r.bif)
          const b = parseBif(bytes)
          if (b) put({ markers: plexMarkers(r.markers), bif: { ...b, bytes } })
        } catch (e) {
          if (!(e instanceof HttpError && e.status === 404)) logError(e, { level: "warn", ctx: "Plex thumbnails", data: { title: item.name } }) // 404 = never generated
        }
      }, (e: unknown) => logError(e, { level: "warn", ctx: "Plex player extras", data: { title: item.name } }))
    }
    return () => { on = false }
  }, [item.id, live, plex?.id, jf?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = st.id === item.id ? st : null

  /* BIF frames become object URLs on first use, revoked with the title */
  const urls = useRef(new Map<number, string>())
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current.clear() }, [cur?.bif])

  const thumb = useMemo(() => {
    if (cur?.sheet && jf) {
      const s = cur.sheet
      return (t: number): Thumb => { const k = tileAt(s, t); return { url: jellyfinTrickplayUrl(jf, item, s.width, k.sheet), w: s.w, h: s.h, x: k.x, y: k.y } }
    }
    if (cur?.bif) {
      const b = cur.bif
      return (t: number): Thumb | null => {
        const i = Math.min(b.frames.length - 1, Math.max(0, Math.floor(t / b.every)))
        let u = urls.current.get(i)
        if (!u) { const [a, z] = b.frames[i]; u = URL.createObjectURL(new Blob([b.bytes.slice(a, z)], { type: "image/jpeg" })); urls.current.set(i, u) }
        return { url: u, w: 240, h: 135 } // Plex "sd" index frames are 240 wide; the img keeps its own ratio
      }
    }
    return null
  }, [cur?.sheet, cur?.bif, jf?.id, item.id]) // eslint-disable-line react-hooks/exhaustive-deps

  return { markers: cur?.markers ?? NONE, thumb }
}
export type Extras = ReturnType<typeof useExtras>
