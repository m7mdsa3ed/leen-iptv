// one bundled face (TVs load from file://): Atkinson Hyperlegible, drawn for legibility on poor screens; 400 + 700, Latin only.
// Arabic uses the system Arabic stack (no extra download on an old TV).
import "@fontsource/atkinson-hyperlegible/latin-400.css"
import "@fontsource/atkinson-hyperlegible/latin-700.css"
import "./lite.css"
import type { LayoutDef } from "../types"
import { TABS_LITE } from "../tabs"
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

/** Lite: the fastest layout for old TVs. Text-first lists with small thumbnails, solid bars, no backdrops, no motion by default. */
const def: LayoutDef = { id: "lite", Shell, Home, tabs: TABS_LITE, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
