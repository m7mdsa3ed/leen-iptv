// node scripts/player.check.ts - player feature logic (src/player/features-pure.ts)
import assert from "node:assert/strict"
import {
  activeMarker, classify, creditsAt, dragLevel, dragSeconds, GUESS_SKIP, jellyfinSegments, jellyfinTrickplay, markersFor, nextSeek,
  parseBif, plexMarkers, seekStep, serverOffset, shiftMinutes, shiftStamp, skipTarget, tileAt,
} from "../src/player/features-pure.ts"

// Plex markers: ms offsets, intro + credits kept, unknown types and too-short spans dropped, sorted
const pm = plexMarkers({ Marker: [
  { type: "credits", startTimeOffset: 2_500_000, endTimeOffset: 2_640_000 },
  { type: "intro", startTimeOffset: 30_000, endTimeOffset: 95_000 },
  { type: "bookmark", startTimeOffset: 1000, endTimeOffset: 9000 },
  { type: "intro", startTimeOffset: 5000, endTimeOffset: 5500 },
] })
assert.deepEqual(pm, [{ kind: "intro", start: 30, end: 95 }, { kind: "credits", start: 2500, end: 2640 }])
assert.deepEqual(plexMarkers(undefined), [])

// Jellyfin segments: ticks, Outro = credits
const js = jellyfinSegments({ Items: [{ Type: "Outro", StartTicks: 25_000_000_000, EndTicks: 26_400_000_000 }, { Type: "Intro", StartTicks: 300_000_000, EndTicks: 950_000_000 }, { Type: "Unknown", StartTicks: 0, EndTicks: 1e9 }] })
assert.deepEqual(js, [{ kind: "intro", start: 30, end: 95 }, { kind: "credits", start: 2500, end: 2640 }])

// no server markers: the fixed intro guess on long episodes only
assert.equal(markersFor([], { episode: true, dur: 1800 })[0].guess, true)
assert.deepEqual(markersFor([], { episode: true, dur: 600 }), [])
assert.deepEqual(markersFor([], { episode: false, dur: 7200 }), [])
assert.equal(markersFor(pm, { episode: true, dur: 2640 }), pm)

// active marker and where Skip lands
assert.equal(activeMarker(pm, 10), null)
assert.equal(activeMarker(pm, 40)?.kind, "intro")
assert.equal(activeMarker(pm, 94.8), null) // the last half second: nothing to skip
assert.equal(activeMarker(pm, 2600)?.kind, "credits")
assert.equal(skipTarget(pm[0], 40), 95)
const g = markersFor([], { episode: true, dur: 1800 })[0]
assert.equal(skipTarget(g, 30), 30 + GUESS_SKIP)

// credits near the end move the Next card; credits mid-film (a post-credits scene far off) do not
assert.equal(creditsAt(pm, 2640), 2500)
assert.equal(creditsAt([{ kind: "credits", start: 1000, end: 1100 }], 7200), null)
assert.equal(creditsAt([g], 1800), null)
assert.equal(creditsAt(pm, 0), null)

// Jellyfin trickplay: the width closest to the wanted one
const tp = jellyfinTrickplay({ Trickplay: { abc: { 320: { Width: 320, Height: 180, TileWidth: 10, TileHeight: 10, ThumbnailCount: 500, Interval: 10000 }, 160: { Width: 160, Height: 90, TileWidth: 10, TileHeight: 10, ThumbnailCount: 500, Interval: 10000 } } } }, "abc", 300)
assert.deepEqual(tp, { width: 320, cols: 10, rows: 10, w: 320, h: 180, every: 10 })
assert.equal(jellyfinTrickplay({}, "abc"), null)
assert.equal(jellyfinTrickplay({ Trickplay: { other: { 320: { Width: 320, Height: 180, TileWidth: 10, TileHeight: 10, Interval: 10000 } } } }, "abc")?.width, 320) // one file, other id
// tiles: 10 s apart, 100 per sheet
assert.deepEqual(tileAt(tp!, 0), { sheet: 0, x: 0, y: 0 })
assert.deepEqual(tileAt(tp!, 125), { sheet: 0, x: 2 * 320, y: 1 * 180 })
assert.deepEqual(tileAt(tp!, 1005), { sheet: 1, x: 0, y: 0 })

// BIF: header, two frames, terminator
const bif = new Uint8Array(64 + 3 * 8 + 6)
bif.set([0x89, 0x42, 0x49, 0x46, 0x0d, 0x0a, 0x1a, 0x0a])
const dv = new DataView(bif.buffer)
dv.setUint32(12, 2, true); dv.setUint32(16, 5000, true)
dv.setUint32(64, 0, true); dv.setUint32(68, 88, true)
dv.setUint32(72, 1, true); dv.setUint32(76, 91, true)
dv.setUint32(80, 0xffffffff, true); dv.setUint32(84, 94, true)
assert.deepEqual(parseBif(bif), { every: 5, frames: [[88, 91], [91, 94]] })
assert.equal(parseBif(new Uint8Array(80)), null)

// TV seek ramp: accelerates, clamps to the title
assert.equal(seekStep(0), 10)
assert.equal(seekStep(3), 20)
assert.equal(seekStep(99), 300)
assert.equal(nextSeek(100, 1, 0, 3600), 110)
assert.equal(nextSeek(5, -1, 0, 3600), 0)
assert.equal(nextSeek(3595, 1, 10, 3600), 3599)

// gestures: undecided, seek, brightness (start half), volume (end half); no seek on live
assert.equal(classify({ x0: 100, w: 1000, dx: 5, dy: 5, live: false }), "none")
assert.equal(classify({ x0: 100, w: 1000, dx: 80, dy: 10, live: false }), "seek")
assert.equal(classify({ x0: 100, w: 1000, dx: 80, dy: 10, live: true }), "none")
assert.equal(classify({ x0: 100, w: 1000, dx: 4, dy: -60, live: false }), "bright")
assert.equal(classify({ x0: 800, w: 1000, dx: 4, dy: -60, live: true }), "volume")
assert.equal(classify({ x0: 800, w: 1000, dx: 50, dy: 50, live: false }), "none") // diagonal
assert.ok(dragSeconds(500, 1000, 7200) > 30 && dragSeconds(500, 1000, 7200) < 90)
assert.equal(dragSeconds(-500, 1000, 7200), -dragSeconds(500, 1000, 7200))
assert.equal(dragLevel(0.5, -400, 1000), 1)
assert.equal(dragLevel(0.5, 400, 1000), 0)
assert.equal(dragLevel(0.5, 0, 1000), 0.5)

// catch-up: server offset from one listing, the timeshift stamp in server time, minutes to now
assert.equal(serverOffset("2026-11-26 21:00:00", Date.UTC(2026, 10, 26, 19, 0) / 1000), 120)
assert.equal(serverOffset("garbage", 1), 0)
assert.equal(shiftStamp(Date.UTC(2026, 10, 26, 19, 5), 120), "2026-11-26:21-05")
assert.equal(shiftStamp(Date.UTC(2026, 0, 1, 23, 30), 60), "2026-01-02:00-30")
assert.equal(shiftMinutes(0, 30 * 60_000, 3), 32)
assert.equal(shiftMinutes(0, 10 * 86_400_000, 3), 3 * 1440)

console.log("player.check: ok")
