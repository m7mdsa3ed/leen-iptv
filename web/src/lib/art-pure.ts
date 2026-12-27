// Pure: artwork addresses at the size they are drawn (no alias imports, `node scripts/art.check.ts` can load it).
const TMDB = /\/t\/p\/[^/]+\//
const WIDTHS = [185, 342, 500, 780]

/** A TMDB picture in the smallest size at least `px` wide, whatever size a panel or a provider named. Any other address, and SVGs (served only as they are), come back unchanged. */
export const tmdbAt = (u: string, px: number) => (u.endsWith(".svg") ? u : u.replace(TMDB, `/t/p/w${WIDTHS.find((w) => w >= px) ?? 780}/`))

/** A backdrop for a screen `px` wide: past 1280 the 1920x1080 one. TMDB's next listed size is the original, often 4K; this one its own site uses. Plex and Jellyfin make the size asked for. */
export const backdropAt = (u: string, px: number) =>
  px <= 1280 ? u
  : u.replace(/\/t\/p\/(w780|w1280|original)\//, "/t/p/w1920_and_h1080_bestv2/").replace(/([?&])width=1280&height=720(?=&|$)/, "$1width=1920&height=1080").replace(/([?&])maxWidth=1280(?=&|$)/, "$1maxWidth=1920")
