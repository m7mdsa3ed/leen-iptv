// fonts: Schibsted Grotesk = display + UI (neo-grotesk), JetBrains Mono = labels, counts, numbers; Arabic: Noto Kufi Arabic (bundled: TVs load from file://)
import "@fontsource-variable/schibsted-grotesk/wght.css"
import "@fontsource-variable/jetbrains-mono/wght.css"
import "@fontsource-variable/noto-kufi-arabic/wght.css"
import "./mosaic.css"
import type { LayoutDef } from "../types"
import { TABS_MOSAIC } from "../tabs"
import Shell from "./shell"
import Home from "./home"
import Browse from "./pages/browse"
import Live from "./pages/live"
import Detail from "./pages/detail"
import Profiles from "./pages/profiles"
import Category from "./pages/category"
import Genre from "./pages/genre"
import Person from "./pages/person"
import Settings from "./pages/settings"

/** Mosaic: a dense poster wall with a detail pane that follows focus; no hero anywhere. Gallery look: paper, ink, one cobalt accent, square tiles, hairlines. */
const def: LayoutDef = { id: "mosaic", Shell, Home, tabs: TABS_MOSAIC, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
