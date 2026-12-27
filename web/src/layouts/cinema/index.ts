// fonts: Fraunces = display serif (titles, headings), Archivo = wide-capable sans (UI), Noto Kufi Arabic = Arabic for both (bundled: TVs load from file://)
import "@fontsource-variable/fraunces/opsz.css"
import "@fontsource-variable/fraunces/opsz-italic.css"
import "@fontsource-variable/archivo/wdth.css"
import "@fontsource-variable/noto-kufi-arabic/wght.css"
import "./cinema.css"
import type { LayoutDef } from "../types"
import { TABS_CINEMA } from "../tabs"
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

const def: LayoutDef = { id: "cinema", Shell, Home, tabs: TABS_CINEMA, pages: { movies: Browse, series: Browse, live: Live, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
