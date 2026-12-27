// node scripts/art.check.ts - artwork addresses at the size they are drawn
import assert from "node:assert/strict"
import { backdropAt, tmdbAt } from "../src/lib/art-pure.ts"

const tmdb = (size: string, file = "a.jpg") => `https://image.tmdb.org/t/p/${size}/${file}`
// the smallest size that is wide enough, whatever size the address names; the largest listed one past that
assert.equal(tmdbAt(tmdb("w185"), 288), tmdb("w342"))
assert.equal(tmdbAt(tmdb("original"), 180), tmdb("w185"))
assert.equal(tmdbAt(tmdb("w600_and_h900_bestv2"), 500), tmdb("w500"))
assert.equal(tmdbAt(tmdb("w300"), 2000), tmdb("w780"))
assert.equal(tmdbAt(tmdb("w500", "logo.svg"), 100), tmdb("w500", "logo.svg"))
assert.equal(tmdbAt("https://panel.test/img/1.jpg", 288), "https://panel.test/img/1.jpg")

// a backdrop across the screen: as it is up to 1280, the 1080p one past that
assert.equal(backdropAt(tmdb("w1280"), 1280), tmdb("w1280"))
for (const s of ["w780", "w1280", "original"]) assert.equal(backdropAt(tmdb(s), 1920), tmdb("w1920_and_h1080_bestv2"))
assert.equal(backdropAt("http://plex.test/t?width=1280&height=720&url=x", 1920), "http://plex.test/t?width=1920&height=1080&url=x")
assert.equal(backdropAt("http://jf.test/i?maxWidth=1280", 2560), "http://jf.test/i?maxWidth=1920")
assert.equal(backdropAt("https://panel.test/b.jpg", 1920), "https://panel.test/b.jpg")

console.log("art ok")
