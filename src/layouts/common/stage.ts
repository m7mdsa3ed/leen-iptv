import { useEffect, useState } from "react"
import { fmt } from "@/lib/i18n"
import type { Item } from "@/lib/types"

/** Facts under the stage title: year, rating, two genres (or the category), running time. */
export function facts(i: Item) {
  const r = i.rating && Number.isFinite(Number(i.rating)) ? fmt.decimal(Number(i.rating)) : i.rating
  return [i.year && fmt.digits(i.year), r ? `★ ${r}` : "", i.genres?.slice(0, 2).join(", ") || i.group, i.dur && i.dur > 60 ? fmt.duration(i.dur) : ""].filter(Boolean) as string[]
}

/** Two stacked images: the new one fades in over the previous one, which is dropped once covered. */
export function useLayers(src: string | undefined, key: string) {
  const [layers, setLayers] = useState(() => (src ? [{ k: key, src }] : []))
  useEffect(() => {
    if (!src) return setLayers([])
    setLayers((l) => (l[l.length - 1]?.src === src ? l : [...l.slice(-1), { k: key, src }]))
    const id = setTimeout(() => setLayers((l) => l.slice(-1)), 700)
    return () => clearTimeout(id)
  }, [src, key])
  return layers
}
