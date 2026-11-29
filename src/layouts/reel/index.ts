// fonts: Unbounded = display (titles, counters), Figtree = UI, Cairo = Arabic (bundled: TVs load from file://)
import "@fontsource-variable/unbounded/wght.css"
import "@fontsource-variable/figtree/wght.css"
import "@fontsource-variable/cairo/wght.css"
import "./reel.css"
import type { LayoutDef } from "../types"
import { TABS_REEL } from "../tabs"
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

const def: LayoutDef = { id: "reel", Shell, Home, tabs: TABS_REEL, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
