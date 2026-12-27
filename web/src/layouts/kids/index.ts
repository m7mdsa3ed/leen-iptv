// fonts: Fredoka = the rounded display + UI face (Latin), Baloo Bhaijaan 2 = its rounded Arabic partner (bundled: TVs load from file://)
import "@fontsource-variable/fredoka/wght.css"
import "@fontsource-variable/baloo-bhaijaan-2/wght.css"
import "./kids.css"
import type { LayoutDef } from "../types"
import { TABS_KIDS } from "../tabs"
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

const def: LayoutDef = { id: "kids", Shell, Home, tabs: TABS_KIDS, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
