// fonts: Oswald = condensed display (titles, section heads, numbers), Hanken Grotesk = UI. Latin only: Arabic falls back to the app's Arabic stack (bundled: TVs load from file://)
import "@fontsource-variable/oswald/wght.css"
import "@fontsource-variable/hanken-grotesk/wght.css"
import "./layout.css"
import type { LayoutDef } from "../types"
import { TABS_CLASSIC } from "../tabs"
import Shell from "./shell"
import Home from "./home"
import Browse from "./pages/browse"
import Live from "./pages/live"
import Detail from "./pages/detail"
import Profiles from "./pages/profiles"
import Category from "./pages/category"
import Genre from "./pages/genre"
import Settings from "./pages/settings"

const def: LayoutDef = { id: "classic", Shell, Home, tabs: TABS_CLASSIC, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, settings: Settings } }
export default def
