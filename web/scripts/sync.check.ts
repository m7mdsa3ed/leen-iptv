// node scripts/sync.check.ts
import assert from "node:assert/strict"
import { applySnapshot, buildSnapshot, clockSkewMin, dupSources, emptySnap, mergeSummary, flatten, merge, stable, stamp, type AppSlice, type Stamp } from "../src/lib/sync/merge.ts"

const slice = (o: Partial<AppSlice> = {}): AppSlice => ({ profiles: [{ id: "p1", name: "Me" } as never], sources: [], data: { p1: { favs: [], recents: [], progress: {} } }, settings: { theme: "system", trackHistory: true }, ...o })
const same = (a: unknown, b: unknown) => assert.equal(stable(a), stable(b))

// device A starts, stamps t=0; B identical
let eA: Record<string, Stamp> = stamp({}, flatten(slice()), 0)
const A0 = buildSnapshot(slice(), eA, {}, 1000)

// A favorites x at t=10, then removes y
let a = slice({ data: { p1: { favs: ["x", "y"], recents: [], progress: { m1: { pos: 5, dur: 100, t: 50 } } } } })
eA = stamp(eA, flatten(a), 10)
a = slice({ data: { p1: { favs: ["x"], recents: [], progress: { m1: { pos: 5, dur: 100, t: 50 } } } } })
eA = stamp(eA, flatten(a), 20)
assert.equal(eA["f/p1/y"].del, 1)
const SA = buildSnapshot(a, eA, {}, 30)

// B: favorites y (t=15, before A's removal), z (t=16); progress newer on m1; source added; theme changed
let b = slice({ data: { p1: { favs: ["z", "y"], recents: [], progress: { m1: { pos: 90, dur: 100, t: 60 } } } }, sources: [{ id: "s1", name: "S" } as never], settings: { theme: "dark", trackHistory: true } })
let eB = stamp(stamp({}, flatten(slice()), 0), flatten(b), 16)
const SB = buildSnapshot(b, eB, { "p1/2026-01-01": { sec: 5, sessions: 1, live: 0, movie: 5, series: 0 } }, 30)

const M = merge(SA, SB)
same(M, merge(SB, SA)) // commutative
same(merge(M, M), M) // idempotent
same(merge(M, SA), M)
assert.equal(M.e["f/p1/y"].del, 1) // A's later removal beats B's earlier add
assert.ok(!M.e["f/p1/z"].del && !M.e["f/p1/x"].del) // union
assert.equal(M.progress["p1/m1"].pos, 90) // newest progress wins
assert.equal(M.e["c/theme"].v, "dark") // LWW per setting
assert.ok(M.e["s/s1"] && !M.e["s/s1"].del) // new source arrives
assert.equal(M.days["p1/2026-01-01"].sec, 5)

// applying to A: favorites newest first, source added, profile/theme updated, stamps stable (no echo)
const ap = applySnapshot(a, M)
assert.deepEqual(ap.slice.data.p1.favs.sort(), ["x", "z"])
assert.equal(ap.slice.sources.length, 1)
assert.equal(ap.slice.settings.theme, "dark")
assert.equal(ap.slice.data.p1.progress.m1.pos, 90)
assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps) // nothing to restamp

// deletions propagate: B removes the source later, A (still has it) loses it
const b2 = { ...b, sources: [] }
const eB2 = stamp(eB, flatten(b2), 40)
const M2 = merge(M, buildSnapshot(b2, eB2, {}, 50))
assert.equal(M2.e["s/s1"].del, 1)
assert.equal(applySnapshot(ap.slice, M2).slice.sources.length, 0)
// a re-created entity after deletion wins again
const eB3 = stamp(eB2, flatten(b), 60)
assert.ok(!merge(M2, buildSnapshot(b, eB3, {}, 70)).e["s/s1"].del)

// deleting a profile drops its data on apply
const M3 = merge(M, { ...emptySnap(), e: { "p/p1": { t: 999, del: 1 } } })
const ap3 = applySnapshot(a, M3)
assert.equal(ap3.slice.profiles.length, 0)
assert.deepEqual(ap3.slice.data, {})
assert.equal(A0.e["p/p1"].t, 0)
console.log("sync ok")

// display settings: synced once set, never written while undefined
{
  const a = slice({ settings: { theme: "system", trackHistory: true } })
  assert.equal(flatten(a)["c/cardSize"], undefined)
  const b = slice({ settings: { theme: "system", trackHistory: true, cardSize: "large", colorTheme: "forest", homeOrder: ["live", "cont"] } })
  const f = flatten(b)
  assert.equal(f["c/cardSize"].v, "large")
  assert.equal(f["c/colorTheme"].v, "forest")
  assert.equal(flatten(a)["c/colorTheme"], undefined)
  assert.deepEqual(f["c/homeOrder"].v, ["live", "cont"])
}
console.log("display settings ok")

// player studio: the keys follow the account, a part id this build does not know rides along, showing everything again (empty list) propagates
{
  const bare = slice({ settings: { theme: "system", trackHistory: true } })
  for (const k of ["playerHide", "playerSize", "playerBar"]) assert.equal(flatten(bare)[`c/${k}`], undefined)
  const a = slice({ settings: { theme: "system", trackHistory: true, playerHide: ["info", "laterPart"], playerSize: "large", playerBar: "ivory" } })
  const eA = stamp({}, flatten(a), 10)
  const M = merge(buildSnapshot(a, eA, {}, 20), buildSnapshot(bare, stamp({}, flatten(bare), 5), {}, 20))
  const ap = applySnapshot(bare, M)
  assert.deepEqual([ap.slice.settings.playerHide, ap.slice.settings.playerSize, ap.slice.settings.playerBar], [["info", "laterPart"], "large", "ivory"])
  assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps) // no echo
  const a2 = slice({ settings: { ...a.settings, playerHide: [] } })
  const M2 = merge(M, buildSnapshot(a2, stamp(eA, flatten(a2), 30), {}, 40))
  assert.deepEqual(applySnapshot(ap.slice, M2).slice.settings.playerHide, [])
}
console.log("player studio ok")

// manual TMDB matches: one entity per title, so different titles matched on two devices both survive; a reset propagates
{
  const K1 = "movie:el fil el azraq:2014", K2 = "series:la totfe2 el shams:"
  const a = slice({ settings: { theme: "system", trackHistory: true, metaMatch: { [K1]: { id: "279690", title: "الفيل الأزرق", poster: "p.jpg" } } } })
  const b = slice({ settings: { theme: "system", trackHistory: true, metaMatch: { [K2]: "120911" } } })
  const eA = stamp({}, flatten(a), 10), eB = stamp({}, flatten(b), 20)
  const M = merge(buildSnapshot(a, eA, {}, 30), buildSnapshot(b, eB, {}, 30))
  const ap = applySnapshot(a, M)
  assert.deepEqual(ap.slice.settings.metaMatch, { [K1]: { id: "279690", title: "الفيل الأزرق", poster: "p.jpg" }, [K2]: "120911" }) // display info rides along; old id-only entries still load
  assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps) // no echo
  // B resets K2 later: A loses it, and with no matches left the setting is undefined
  const b2 = slice({ settings: { theme: "system", trackHistory: true } })
  const M2 = merge(merge(M, buildSnapshot(b2, stamp(eB, flatten(b2), 40), {}, 50)), { ...emptySnap(), e: { [`m/${encodeURIComponent(K1)}`]: { t: 60, del: 1 } } })
  assert.equal(applySnapshot(ap.slice, M2).slice.settings.metaMatch, undefined)
}
console.log("meta match ok")

// manual channel logos: one entity per channel key, both devices' picks survive
{
  const a = slice({ settings: { theme: "system", trackHistory: true, logoMatch: { beinsports1: "a.png" } } })
  const b = slice({ settings: { theme: "system", trackHistory: true, logoMatch: { mbc1: "b.png" } } })
  const M = merge(buildSnapshot(a, stamp({}, flatten(a), 10), {}, 30), buildSnapshot(b, stamp({}, flatten(b), 20), {}, 30))
  const ap = applySnapshot(a, M)
  assert.deepEqual(ap.slice.settings.logoMatch, { beinsports1: "a.png", mbc1: "b.png" })
  assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps) // no echo
  // "Remove all" on A later: B loses both (tombstones), and the setting is undefined again
  const a2 = slice({ settings: { theme: "system", trackHistory: true } })
  const M2 = merge(M, buildSnapshot(a2, stamp(ap.stamps, flatten(a2), 40), {}, 50))
  assert.equal(applySnapshot(b, M2).slice.settings.logoMatch, undefined)
  // an import on B (many at once) reaches A
  const b3 = slice({ settings: { theme: "system", trackHistory: true, logoMatch: { x: "https://x", y: "https://y" }, metaMatch: { "movie:z:": "3" } } })
  const M3 = merge(M2, buildSnapshot(b3, stamp({}, flatten(b3), 60), {}, 70))
  const a3 = applySnapshot(a2, M3).slice.settings
  assert.deepEqual([a3.logoMatch, a3.metaMatch], [{ x: "https://x", y: "https://y" }, { "movie:z:": "3" }])
}
console.log("logo match ok")

// titles no provider knew: both devices' lists merge, a manual match (removal) reaches the other device
{
  const a = slice({ settings: { theme: "system", trackHistory: true, unmatched: { "movie:a:": "s1|1" } } })
  const b = slice({ settings: { theme: "system", trackHistory: true, unmatched: { "movie:b:": "s1|2" } } })
  const M = merge(buildSnapshot(a, stamp({}, flatten(a), 10), {}, 30), buildSnapshot(b, stamp({}, flatten(b), 20), {}, 30))
  const ap = applySnapshot(a, M)
  assert.deepEqual(ap.slice.settings.unmatched, { "movie:a:": "s1|1", "movie:b:": "s1|2" })
  assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps)
  const a2 = slice({ settings: { theme: "system", trackHistory: true, unmatched: { "movie:b:": "s1|2" } } })
  const M2 = merge(M, buildSnapshot(a2, stamp(ap.stamps, flatten(a2), 40), {}, 50))
  assert.deepEqual(applySnapshot(b, M2).slice.settings.unmatched, { "movie:b:": "s1|2" })
}
console.log("unmatched ok")


// clock skew: within 2 min = fine, beyond = minutes off (either direction)
assert.equal(clockSkewMin(1e9, 1e9 + 119000), 0)
assert.equal(clockSkewMin(1e9, 1e9 + 600000), 10)
assert.equal(clockSkewMin(1e9 + 3600000, 1e9), 60)
console.log("clock skew ok")

// merge summary: counts what the other device changed, by kind
{
  const a = slice({ sources: [{ id: "s1" }] as never })
  const b = slice({ sources: [{ id: "s1" }, { id: "s2" }] as never, data: { p1: { favs: ["x"], recents: [], progress: {} } } })
  const la = buildSnapshot(a, stamp({}, flatten(a), 10), {}, 20)
  const lb = buildSnapshot(b, stamp({}, flatten(b), 30), {}, 40)
  const n = mergeSummary(la, merge(la, lb))
  assert.equal(n.sources, 2) // s2 is new and s1 was re-stamped later by b; ponytail: counts any entity that differs
  assert.equal(mergeSummary(la, la).sources + mergeSummary(la, la).other, 0)
}
console.log("merge summary ok")

// per-device server pick: changing only `server` on a multi-address source is not a change, and a merge keeps this device's pick
{
  const jf = (server: string) => ({ id: "j1", type: "jellyfin", server, localServer: "http://192.168.1.5:8096", remoteServer: "https://jf.example.com", serverId: "abc", userId: "u" })
  const a = slice({ sources: [jf("http://192.168.1.5:8096")] as never })
  const st = stamp({}, flatten(a), 10)
  const a2 = slice({ sources: [jf("https://jf.example.com")] as never })
  assert.equal(stamp(st, flatten(a2), 99), st) // no restamp, so no ping-pong between devices
  const remote = buildSnapshot(a, st, {}, 20)
  const b = slice({ sources: [jf("https://jf.example.com")] as never })
  const ap = applySnapshot(b, remote)
  assert.equal((ap.slice.sources[0] as { server?: string }).server, "https://jf.example.com") // B keeps its own active address
  assert.equal(stamp(ap.stamps, flatten(ap.slice), 99), ap.stamps)
  // a plain source (single address) still syncs its server
  const x1 = slice({ sources: [{ id: "x", type: "xtream", server: "http://a" }] as never }), x2 = slice({ sources: [{ id: "x", type: "xtream", server: "http://b" }] as never })
  assert.notEqual(flatten(x1)["s/x"].h, flatten(x2)["s/x"].h)
}
// duplicate sources: same account on the same server under two ids
assert.equal(dupSources([{ id: "1", type: "xtream", server: "http://h/", user: "u" }, { id: "2", type: "xtream", server: "http://H", user: "u" }, { id: "3", type: "xtream", server: "http://h", user: "v" }] as never), 1)
console.log("server pick + dupes ok")
// a TV's MCP server: the phone's switch and the TV's address are separate entities, so neither undoes the other
{
  const dev = { name: "LG webOS TV", url: "http://192.168.1.8:47800/mcp" }
  const tv = slice({ settings: { mcpAccess: { d1: { on: true, token: "t1" } }, mcpDevices: { d1: dev } } })
  const stT = stamp({}, flatten(tv), 10)
  const first = buildSnapshot(tv, stT, {}, 10)
  const phone = applySnapshot(slice(), first)
  assert.deepEqual(phone.slice.settings.mcpDevices, { d1: dev })
  const off = { ...phone.slice, settings: { ...phone.slice.settings, mcpAccess: { d1: { on: false, token: "t1" } } } }
  const fromPhone = buildSnapshot(off, stamp(phone.stamps, flatten(off), 20), {}, 20)
  const moved = { ...tv, settings: { ...tv.settings, mcpDevices: { d1: { ...dev, url: "http://192.168.1.9:47800/mcp" } } } }
  const fromTv = buildSnapshot(moved, stamp(stT, flatten(moved), 30), {}, 30)
  const got = applySnapshot(moved, merge(fromTv, fromPhone)).slice.settings
  assert.equal(got.mcpAccess!.d1.on, false)
  assert.equal(got.mcpDevices!.d1.url, "http://192.168.1.9:47800/mcp")
  assert.equal(applySnapshot(slice(), buildSnapshot(slice(), stamp({}, flatten(slice()), 1), {}, 1)).slice.settings.mcpAccess, undefined)
  console.log("mcp sync ok")
}
// a Stremio source: under x/, out of the order, without the torrent server; a merge keeps its place and what is this device's
{
  const login = { authKey: "K1", email: "a@b.c", addons: ["https://a/manifest.json"] }
  const st = { id: "st", type: "stremio", name: "Stremio", addons: [], login, torrentServer: "http://127.0.0.1:11470" }
  const x = slice({ sources: [st as never, { id: "s1", name: "S" } as never] })
  const ex = stamp({}, flatten(x), 10)
  const snap = buildSnapshot(x, ex, {}, 10)
  assert.ok(!("s/st" in snap.e) && !JSON.stringify(snap.e["x/st"].v).includes("torrentServer") && JSON.stringify(snap).includes("K1"))
  assert.deepEqual(snap.e["c/sourceOrder"].v, ["s1"])
  const back = applySnapshot(x, snap).slice
  assert.deepEqual(back.sources.map((y) => y.id), ["st", "s1"])
  assert.equal((back.sources[0] as never as typeof st).torrentServer, st.torrentServer)
  // the account's addons read anew are no change; another key is
  const read = (over: object) => flatten(slice({ sources: [{ ...st, login: { ...login, ...over } } as never] }))["x/st"].h
  assert.equal(read({ addons: [] }), flatten(x)["x/st"].h)
  assert.notEqual(read({ authKey: "K2" }), flatten(x)["x/st"].h)
  // a new device gets it, after its own
  const fresh = applySnapshot(slice({ sources: [{ id: "own", type: "m3u", name: "O" } as never] }), merge(snap, buildSnapshot(slice(), stamp({}, flatten(slice()), 5), {}, 5)))
  assert.equal(fresh.slice.sources.at(-1)!.id, "st")
  assert.equal(fresh.stamps["x/st"].t, 10)
  // removed on one device: removed on the other
  const gone = slice({ sources: [{ id: "s1", name: "S" } as never] })
  const del = merge(snap, buildSnapshot(gone, stamp(ex, flatten(gone), 20), {}, 20))
  assert.deepEqual(applySnapshot(x, del).slice.sources.map((y) => y.id), ["s1"])
  assert.equal(mergeSummary(snap, del).sources, 1)
  console.log("stremio sync ok")
}
