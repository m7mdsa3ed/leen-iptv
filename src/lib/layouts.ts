export const LAYOUT_IDS = ["spotlight", "classic", "cinema", "mosaic", "channel", "kids", "lite", "reel"] as const
export type LayoutId = (typeof LAYOUT_IDS)[number]
export const DEFAULT_LAYOUT: LayoutId = "spotlight"

export const LAYOUTS_META: { id: LayoutId; name: string }[] = [{ id: "spotlight", name: "Spotlight" }, { id: "classic", name: "Classic" }, { id: "cinema", name: "Cinema" }, { id: "mosaic", name: "Mosaic" }, { id: "channel", name: "Channel" }, { id: "kids", name: "Kids" }, { id: "lite", name: "Lite" }, { id: "reel", name: "Reel" }]
