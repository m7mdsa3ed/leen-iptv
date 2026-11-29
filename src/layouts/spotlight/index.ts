// fonts: Bricolage Grotesque = display (titles, row heads), Readex Pro = UI, Latin + Arabic (bundled: TVs load from file://)
import "@fontsource-variable/bricolage-grotesque/wght.css"
import "@fontsource-variable/readex-pro/wght.css"
import "./spotlight.css"
import "./screens.css"
import type { LayoutDef } from "../types"
import { TABS_SPOTLIGHT } from "../tabs"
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

const def: LayoutDef = { id: "spotlight", Shell, Home, tabs: TABS_SPOTLIGHT, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
