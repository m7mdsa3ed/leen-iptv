import { CalendarClock, Clapperboard, Film, House, Image, Music, Tv } from "lucide-react"
import type { LayoutTab } from "./types"

const tab = (key: string, label: string, labelKey: string, icon: LayoutTab["icon"], route = key): LayoutTab => ({ key, label, labelKey, route, icon })
/** Default tab lists for the layout (def.tabs). */
export const TABS_CLASSIC = [tab("home", "For you", "nav.forYou", House), tab("live", "Live", "nav.live", Tv), tab("movies", "Movies", "nav.movies", Film), tab("series", "Shows", "nav.shows", Clapperboard)]
export const TABS_SPOTLIGHT = [tab("home", "Home", "nav.home", House), tab("movies", "Movies", "nav.movies", Film), tab("series", "Shows", "nav.shows", Clapperboard), tab("live", "Live", "nav.live", Tv)]
export const TABS_CINEMA = [tab("home", "Tonight", "cn.tab.tonight", House), tab("movies", "Films", "cn.tab.films", Film), tab("series", "Series", "cn.tab.series", Clapperboard), tab("live", "Guide", "cn.tab.guide", Tv)]
export const TABS_MOSAIC = [tab("home", "Home", "mo.tab.home", House), tab("movies", "Movies", "mo.tab.movies", Film), tab("series", "Shows", "mo.tab.shows", Clapperboard), tab("live", "Live", "mo.tab.live", Tv)]
/** Channel: live TV is the Home page (route home), so its first tab is Live; the live route is the Guide (time grid). */
export const TABS_CHANNEL = [tab("home", "Live", "ch.tab.live", Tv), tab("live", "Guide", "ch.tab.guide", CalendarClock), tab("movies", "Movies", "ch.tab.movies", Film), tab("series", "Shows", "ch.tab.shows", Clapperboard)]
export const TABS_KIDS = [tab("home", "Home", "kd.tab.home", House), tab("movies", "Movies", "kd.tab.movies", Film), tab("series", "Cartoons & shows", "kd.tab.shows", Clapperboard), tab("live", "TV", "kd.tab.live", Tv)]
export const TABS_LITE = [tab("home", "Home", "lt.tab.home", House), tab("live", "Live", "lt.tab.live", Tv), tab("movies", "Movies", "lt.tab.movies", Film), tab("series", "Shows", "lt.tab.shows", Clapperboard)]
export const TABS_REEL = [tab("home", "For you", "rl.tab.forYou", House), tab("movies", "Movies", "rl.tab.movies", Film), tab("series", "Shows", "rl.tab.shows", Clapperboard), tab("live", "Live", "rl.tab.live", Tv)]
/** Added to a layout's tabs when a source has such a library (not Kids). */
export const TABS_MEDIA = [tab("music", "Music", "nav.music", Music), tab("photos", "Photos", "nav.photos", Image)]
