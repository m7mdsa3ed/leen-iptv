// fonts (bundled: TVs load from file://): Sofia Sans Condensed = the console UI face (Latin), Doto = dot-matrix LED digits
// (channel numbers, clock), Readex Pro = the Arabic fallback (already a dependency).
import "@fontsource-variable/sofia-sans-condensed/wght.css"
import "@fontsource-variable/doto/wght.css"
import "@fontsource-variable/readex-pro/wght.css"
import "./channel.css"
import type { LayoutDef } from "../types"
import { TABS_CHANNEL } from "../tabs"
import Shell from "./shell"
import Home from "./home"
import Browse from "./pages/browse"
import Guide from "./pages/guide"
import Detail from "./pages/detail"
import Profiles from "./pages/profiles"
import Category from "./pages/category"
import Genre from "./pages/genre"
import Person from "./pages/person"
import Settings from "./pages/settings"

/** Channel: live TV first, like a cable box. Home = the live monitor + channel list, Guide (route live) = the time grid; Movies / Shows are the secondary tabs. */
const def: LayoutDef = { id: "channel", Shell, Home, tabs: TABS_CHANNEL, pages: { movies: Browse, series: Browse, live: Guide, detail: Detail, profiles: Profiles, category: Category, genre: Genre, person: Person, settings: Settings } }
export default def
