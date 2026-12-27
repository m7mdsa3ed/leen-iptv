import type { Dict } from "../../pure.ts"

// Lite layout (src/layouts/lite); namespace `lt`
const d: Dict = {
  "lt.tab.home": "Home",
  "lt.tab.live": "Live",
  "lt.tab.movies": "Movies",
  "lt.tab.shows": "Shows",
  "lt.count.titles": { one: "{n} title", other: "{n} titles" },
  "lt.count.channels": { one: "{n} channel", other: "{n} channels" },
  "lt.pct": "{n}%",
  "lt.row.fav": "In your watchlist",
  "lt.row.locked": "Locked",
  "lt.home.browse": "Browse categories",
  "lt.home.empty": "Nothing here yet. Start something from Movies or Live and it shows up here.",
  "lt.live.num": "Ch {n}",
  "lt.live.now": "Now",
  "lt.live.next": "Next",
  "lt.live.guide": "Loading guide",
  "lt.live.noGuide": "No guide for this channel",
  "lt.live.hint": "Select a channel to see what is on. Click to watch.",
  "lt.genre.kicker": "Genre",
  "lt.detail.about": "About",
  "lt.detail.genres": "Genres",
  "lt.detail.extras": "Trailers and extras",
  "lt.detail.noPlot": "No description.",
  "lt.person.kicker": "Person",
  "lt.profiles.locked": "PIN locked",
}
export default d
