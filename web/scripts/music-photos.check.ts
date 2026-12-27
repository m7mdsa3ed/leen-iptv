// node scripts/music-photos.check.ts
import assert from "node:assert/strict"
import { jfLibraryMedia, jfMedia, plexLibraryMedia, plexMedia, playsDirect, shuffled } from "../src/lib/music-photos-pure.ts"

assert.equal(jfLibraryMedia("music"), "music")
assert.equal(jfLibraryMedia("homevideos"), "photos")
assert.equal(jfLibraryMedia("movies"), undefined)
assert.equal(plexLibraryMedia("artist"), "music")
assert.equal(plexLibraryMedia("photo"), "photos")
assert.equal(plexLibraryMedia("show"), undefined)

const jf = (id: string, w: number, h: number, tag?: string) => `IMG/${id}/${w}x${h}/${tag}`
assert.deepEqual(
  jfMedia({ Id: "t1", Type: "Audio", Name: "One", IndexNumber: 1, AlbumArtist: "Fairuz", AlbumId: "al1", AlbumPrimaryImageTag: "a", RunTimeTicks: 1800000000 }, "s1", jf),
  { id: "s1|t1", sid: "t1", source: "s1", kind: "track", title: "One", art: "IMG/al1/400x400/a", sub: "Fairuz", num: 1, dur: 180 },
)
const photo = jfMedia({ Id: "p1", Type: "Photo", Name: "Sea", ImageTags: { Primary: "x" } }, "s1", jf)!
assert.equal(photo.full, "IMG/p1/1920x1080/x")
assert.equal(jfMedia({ Id: "f", Type: "PhotoAlbum", Name: "2024" }, "s1", jf)!.media, "photos")
assert.equal(jfMedia({ Id: "m", Type: "Movie", Name: "Heat" }, "s1", jf), undefined, "videos belong to the video pages")

const plex = (path: string, w: number, h: number, cover: boolean) => `IMG${path}/${w}x${h}/${cover ? "cover" : "fit"}`
assert.deepEqual(
  plexMedia({ ratingKey: "30", type: "track", title: "One", index: 1, duration: 180000, grandparentTitle: "Fairuz", parentThumb: "/t/20",
    Media: [{ audioCodec: "flac", Part: [{ key: "/library/parts/1/file.flac" }] }] }, "s2", plex),
  { id: "s2|30", sid: "30", source: "s2", kind: "track", title: "One", art: "IMG/t/20/400x400/cover", sub: "Fairuz", num: 1, dur: 180, part: "/library/parts/1/file.flac", codec: "flac" },
)
assert.equal(plexMedia({ ratingKey: "40", type: "photo", title: "2024" }, "s2", plex)!.kind, "folder")
assert.equal(plexMedia({ ratingKey: "41", type: "photo", title: "Sea", thumb: "/t/41", Media: [{}] }, "s2", plex)!.full, "IMG/t/41/1920x1080/fit")
assert.equal(plexMedia({ ratingKey: "1", type: "movie", title: "Heat" }, "s2", plex), undefined)

assert.ok(playsDirect("flac") && playsDirect("pcm_s16le") && playsDirect("mp3"))
assert.ok(!playsDirect("alac") && !playsDirect("eac3") && !playsDirect(undefined))

const list = Array.from({ length: 20 }, (_, i) => i)
let seed = 1
const mixed = shuffled(list, () => (seed = (seed * 48271) % 2147483647) / 2147483647)
assert.notDeepEqual(mixed, list)
assert.deepEqual([...mixed].sort((a, b) => a - b), list)
assert.deepEqual(list[0], 0, "the list itself is left as it was")

console.log("music-photos ok")
