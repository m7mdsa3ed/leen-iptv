// node scripts/stremio-account.check.ts: what the Stremio settings page writes to an account, against a fake one.
// Everything here is made up: no request leaves this script.
import assert from "node:assert/strict"
import {
  activeFilter, changeAddons, changeCatalog, changePreset, effective, filtered, keep, keepBackup, keptFor, lists, presetList, readCollection,
  Refused, turnOn, words, type AddonChange, type CatalogChange, type Entry, type Io, type Store, type Why,
} from "../src/lib/stremio/account-pure.ts"
import { Stremio, type Env } from "../src/lib/stremio/client.ts"
import { readStream, type Obj } from "../src/lib/stremio/core-pure.ts"
import { mergeSources } from "../src/lib/merge-pure.ts"
import type { Source } from "../src/lib/types.ts"

const NOW = Date.parse("2026-12-29T00:00:00Z")
const A = "https://a.test/key-a/manifest.json", B = "https://b.test/manifest.json", C = "https://c.test/manifest.json"
const LOCAL = "http://127.0.0.1:11470/local-addon/manifest.json"
const collection = (): Obj[] => [
  {
    transportUrl: A, transportName: "http", flags: { official: true, protected: true, extra: 1 },
    manifest: {
      name: "A", types: ["movie", "series"], resources: ["catalog", "meta"], unknown: { deep: [1] },
      catalogs: [
        { type: "movie", id: "top", extra: [{ name: "search" }, { name: "skip" }] },
        { type: "movie", id: "year", extra: [{ name: "genre", isRequired: true, options: ["2026"] }] },
        { type: "series", id: "last", extra: [{ name: "lastVideosIds", isRequired: true }] },
      ],
    },
  },
  { transportUrl: B, manifest: { name: "B", resources: ["stream"], types: ["movie"], catalogs: [] }, somethingNew: "kept" },
  { transportUrl: C, manifest: { name: "C", types: ["movie", "series"], resources: [{ name: "catalog" }], catalogs: [{ type: "movie", id: "c1" }, { type: "series", id: "c2", extraSupported: ["search"] }] } },
]
const WEIGHTS = () => ({ board: [3, -1, [2, "Mine"]], search: [1, 2], streams: [1], later: { kept: true } })

/** A fake account: what it holds, what was asked of it, and ways to make it fail. */
function account(o: { addons?: Obj[]; weights?: unknown; presets?: unknown; features?: Obj; premium?: string; profiles?: Obj } = {}) {
  const a = {
    addons: o.addons ?? collection(), weights: o.weights, presets: o.presets,
    calls: [] as string[], sent: {} as Record<string, Obj>, copies: [] as { kind: string; value: unknown }[],
    answers: {} as Record<string, () => unknown>, noCopy: false,
  }
  const io: Io = {
    now: () => NOW,
    backup: (_user, kind, value) => {
      if (a.noCopy) throw new Error("full")
      a.copies.push({ kind, value: structuredClone(value) })
    },
    call: async (path, body) => {
      a.calls.push(path)
      if (a.answers[path]) return a.answers[path]()
      if (path === "getUser") return structuredClone({
        _id: "u1", premium_expire: o.premium ?? null, features: o.features ?? { catalogWeights: true, streamPresets: true },
        premiumPrefs: { catalogWeights: a.weights, streamPresets: a.presets, userProfiles: o.profiles },
      })
      if (path === "addonCollectionGet") return structuredClone({ addons: a.addons, lastModified: "x" })
      a.sent[path] = structuredClone(body)
      if (path === "addonCollectionSet") a.addons = body.addons as Obj[]
      if (path === "premiumPrefs/saveCatalogWeights") a.weights = body.catalogWeights
      if (path === "premiumPrefs/saveStreamPresets") a.presets = body.streamPresets
      return { success: true }
    },
  }
  return { a, io }
}
const SET = "addonCollectionSet", ORDER = "premiumPrefs/saveCatalogWeights", FILTERS = "premiumPrefs/saveStreamPresets"
const writes = (calls: string[]) => calls.filter((c) => c === SET || c === ORDER || c === FILTERS)
const refused = (p: Promise<unknown>, why: Why) => assert.rejects(p, (e: unknown) => {
  assert.ok(e instanceof Refused && e.why === why, `wanted ${why}, got ${(e as Refused).why ?? e}`)
  assert.ok(!/a\.test|key-a|SECRET/.test(e.message))
  return true
})
const entries = () => readCollection({ addons: collection() })!
const name = (c: { id: string; url: string }) => c.id || c.url
const key = (url: string, type: string, id: string) => `${url}\n${type}\n${id}`
const TOP = key(A, "movie", "top"), C1 = key(C, "movie", "c1"), C2 = key(C, "series", "c2")

/* 1. the default lists */
{
  const l = lists(entries())
  assert.deepEqual(l.board.map(name), ["top", "c1", "c2"])
  assert.deepEqual(l.search.map(name), ["top", "c2"])
  assert.deepEqual(l.streams.map(name), [B])
  // the short form: only what it also supports counts as required
  const short = (c: Obj) => lists([{ transportUrl: C, manifest: { resources: ["catalog"], catalogs: [{ type: "movie", id: "x", ...c }] } } as Entry]).search.length
  assert.equal(short({ extraSupported: ["search"], extraRequired: ["search", "genre"] }), 1)
  assert.equal(short({ extraSupported: ["search", "genre"], extraRequired: ["genre"] }), 0)
}
/* 2. the effective order, and the legacy numbers of the board */
{
  const l = lists(entries())
  const got = effective(l, "board", [3, -1, [2, "Mine"]]).items
  assert.deepEqual(got.map((i) => [i.id, i.hidden, i.title]), [["c2", false, undefined], ["top", true, undefined], ["c1", false, "Mine"]])
  // saved when "year" (a required extra) still counted: top, year, c1, c2
  assert.equal(l.legacy.map(name).join(), "top,year,c1,c2")
  assert.deepEqual(effective(l, "board", [4, -1, 2, 3]).items.map((i) => [i.id, i.hidden]), [["c2", false], ["top", true], ["c1", false]])
  assert.deepEqual(effective(l, "board", [9, 2]).unmatched, [9])
}
/* 3. showing a hidden one changes that one number */
{
  const { a, io } = account({ weights: WEIGHTS() })
  await changeCatalog(io, { group: "board", key: TOP, hidden: true })
  assert.deepEqual(a.sent[ORDER], { type: "SaveCatalogWeights", catalogWeights: { ...WEIGHTS(), board: [3, 1, [2, "Mine"]] } })
  assert.deepEqual(a.calls, ["addonCollectionGet", "getUser", ORDER], "read fresh right before the write")
  assert.deepEqual(a.copies, [{ kind: "catalogWeights", value: WEIGHTS() }])
}
/* 4. with none saved, all three groups go */
{
  const { a, io } = account()
  await changeCatalog(io, { group: "board", key: TOP, hidden: false })
  assert.deepEqual(a.sent[ORDER].catalogWeights, { board: [-1, 2, 3], search: [1, 2], streams: [1] })
}
/* 5. moving an addon keeps the saved order on the same catalogs */
{
  const { a, io } = account({ weights: WEIGHTS() })
  await changeAddons(io, { url: C, by: -1, beside: B })
  assert.deepEqual(writes(a.calls), [SET], "A, C, B numbers the catalogs as before")
  a.calls.length = 0
  await changeAddons(io, { url: C, by: -1, beside: A })
  assert.deepEqual((a.addons as Entry[]).map((e) => e.transportUrl), [C, A, B])
  assert.deepEqual(writes(a.calls), [SET, ORDER])
  assert.deepEqual(a.sent[ORDER].catalogWeights, { board: [2, -3, [1, "Mine"]], search: [2, 1], streams: [1], later: { kept: true } })
  assert.deepEqual(a.copies.map((c) => c.kind), ["addons", "addons", "catalogWeights"])
}
{
  // Stremio repaired it itself: nothing more is written
  const { a, io } = account({ weights: WEIGHTS() })
  const call = io.call
  await changeAddons({ ...io, call: async (path, body) => { const r = await call(path, body); if (path === SET) a.weights = { board: [1], search: [], streams: [] }; return r } }, { url: C, by: -1, beside: B })
  assert.deepEqual(writes(a.calls), [SET])
}
{
  // the order could not be saved after the addons were: said as such
  const { a, io } = account({ weights: WEIGHTS(), addons: [collection()[0], collection()[2]] })
  a.answers[ORDER] = () => ({ success: false })
  await refused(changeAddons(io, { url: C, by: -1, beside: A }), "order")
  assert.ok(a.sent[SET])
}
{
  // without the right to an order, only the addons are written
  const { a, io } = account({ weights: WEIGHTS(), features: {} })
  await changeAddons(io, { url: C, by: -1, beside: B })
  assert.deepEqual(a.calls, ["getUser", "addonCollectionGet", SET])
}
/* 6. what is not touched goes back as received, and nothing is written on doubt */
{
  const all = [collection()[0], { transportUrl: LOCAL, flags: { protected: true }, manifest: { name: "Local Files", more: 2 }, odd: null }, ...collection().slice(1)]
  const { a, io } = account({ addons: structuredClone(all) })
  await changeAddons(io, { url: B, by: -1, beside: A })
  assert.deepEqual(a.sent[SET], { type: "AddonCollectionSet", addons: [all[2], all[1], all[0], all[3]] }, "the hidden entry stays where it is")
  assert.equal(JSON.stringify((a.sent[SET].addons as Obj[])[1]), JSON.stringify(all[1]))
  assert.deepEqual(a.copies[0], { kind: "addons", value: all }, "the list as it was is kept first")
  await changeAddons(io, { url: C, remove: true })
  assert.deepEqual(a.sent[SET].addons, [all[2], all[1], all[0]])
}
const move: AddonChange = { url: C, by: -1, beside: B }
const hide: CatalogChange = { group: "board", key: C1, hidden: false }
{
  const { a, io } = account()
  await refused(changeAddons(io, { url: A, remove: true }), "required")
  await refused(changeAddons(io, { url: C, by: -1, beside: A }), "changed") // the screen showed another neighbour
  await refused(changeAddons(io, { url: "https://gone.test/manifest.json", remove: true }), "changed")
  await refused(changeCatalog(io, { group: "board", key: C1, hidden: true }), "changed") // it is not hidden any more
  await refused(changeCatalog(io, { group: "board", key: C1, hidden: false, by: -1, beside: C2 }), "changed")
  assert.deepEqual(writes(a.calls), [])
}
{
  const { a, io } = account({ addons: [collection()[1]] })
  await refused(changeAddons(io, { url: B, remove: true }), "lastAddon")
  assert.deepEqual(writes(a.calls), [])
}
for (const [path, answer] of [
  ["addonCollectionGet", () => { throw new Error("no connection to SECRET") }],
  ["addonCollectionGet", () => ({ addons: [] })],
  ["addonCollectionGet", () => ({ addons: [{ transportUrl: A }] })],
  ["addonCollectionGet", () => undefined],
  ["getUser", () => { throw new Error("HTTP 500") }],
  ["getUser", () => ({ email: "no id" })],
  ["getUser", () => ({ _id: "u1", premiumPrefs: "?" })],
] as const) {
  const { a, io } = account({ weights: WEIGHTS() })
  a.answers[path] = answer
  await refused(changeAddons(io, move), "read")
  await refused(changeCatalog(io, hide), "read")
  assert.deepEqual(writes(a.calls), [])
}
{
  const { a, io } = account({ weights: WEIGHTS() })
  a.answers.getUser = () => { throw Object.assign(new Error("Session does not exist"), { ended: true }) }
  await refused(changeAddons(io, move), "ended")
  delete a.answers.getUser
  a.noCopy = true
  await refused(changeAddons(io, move), "backup")
  await refused(changeCatalog(io, hide), "backup")
  assert.deepEqual(writes(a.calls), [])
}
for (const weights of [{ board: ["1"] }, { board: [[1, "a", "b"]] }, { search: {} }, [1]]) {
  const { a, io } = account({ weights })
  await refused(changeAddons(io, move), "badOrder")
  await refused(changeCatalog(io, hide), "badOrder")
  assert.deepEqual(writes(a.calls), [])
}
{
  const { a, io } = account({ profiles: { u1: { canManageAddons: false } } })
  await refused(changeAddons(io, move), "notAllowed")
  await refused(changeCatalog(io, hide), "notAllowed")
  assert.deepEqual(writes(a.calls), [])
}
for (const answer of [() => ({}), () => ({ success: "true" }), () => { throw new Error("timeout") }]) {
  const { a, io } = account({ weights: WEIGHTS() })
  a.answers[SET] = answer
  await refused(changeAddons(io, move), "unconfirmed")
  assert.ok(!a.calls.includes(ORDER))
}
{
  const { a, io } = account({ weights: { board: [1, 2, 3] } })
  await changeCatalog(io, hide)
  assert.deepEqual(a.sent[ORDER].catalogWeights, { board: [1, -2, 3], search: [1, 2], streams: [1] }, "lists that were not saved go too")
}
/* 7. stream filters */
const streams = [
  { name: "X 720p", url: "s1" },
  { behaviorHints: { filename: "a.1080p.CAM.mkv" }, url: "s2" },
  { description: "1080p BluRay", url: "s3" },
  { title: "4K", url: "s4" },
  { url: "s5" },
].map((s) => readStream(s)!)
{
  const pass = (include: string[], exclude: string[]) => filtered(streams, (s) => s, { name: "f", include, exclude }).map((s) => s.url)
  assert.deepEqual(pass(["4k", "1080p"], ["cam"]), ["s4", "s3"])
  assert.deepEqual(pass([], ["CAM"]), ["s1", "s3", "s4"])
  assert.deepEqual(pass([], []), ["s1", "s2", "s3", "s4", "s5"])
  assert.deepEqual(words(" 4k, ,1080p,4k "), ["4k", "1080p"])
}
{
  const hd = { name: "HD", include: ["1080p"], exclude: [], selected: false, future: 1 }
  const { a, io } = account({ presets: { hd } })
  await refused(changePreset(io, { create: { name: " ", include: ["x"], exclude: [] } }), "noName")
  await refused(changePreset(io, { create: { name: "x", include: [], exclude: [] } }), "noWords")
  assert.deepEqual(a.calls, [])
  await changePreset(io, { create: { name: " HD ", include: ["4k"], exclude: ["cam"] } })
  assert.deepEqual(a.sent[FILTERS], { type: "SaveStreamPresets", streamPresets: { hd, hd_1: { name: "HD", include: ["4k"], exclude: ["cam"], selected: false } } })
  await changePreset(io, { create: { name: "Hd", include: ["4k"], exclude: [] } })
  assert.deepEqual(Object.keys(a.presets as Obj), ["hd", "hd_1", "hd_2"])
  const shown = presetList(a.presets as Record<string, Obj>)
  await refused(changePreset(io, { remove: "hd", was: { ...shown[0], include: ["other"] } }), "changed")
  await changePreset(io, { remove: "hd_1", was: shown.find((p) => p.id === "hd_1")! })
  assert.deepEqual((a.presets as Obj).hd, hd)
  await changePreset(io, { remove: "hd_2", was: presetList(a.presets as Record<string, Obj>).find((p) => p.id === "hd_2")! })
  const n = writes(a.calls).length
  await refused(changePreset(io, { remove: "hd", was: hd }), "lastFilter")
  a.answers.getUser = () => ({ _id: "u1", features: { streamPresets: true }, premiumPrefs: { streamPresets: { hd: 1 } } })
  await refused(changePreset(io, { create: { name: "x", include: ["x"], exclude: [] } }), "badFilters")
  assert.equal(writes(a.calls).length, n)
}
/* what the device keeps */
const storage = (): Store => {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}
{
  const s = storage()
  for (let i = 0; i < 5; i++) keepBackup(s, "u1", "addons", [i], i)
  keepBackup(s, "u1", "streamPresets", null, 9)
  assert.deepEqual(JSON.parse(s.getItem("leen-stremio-backup")!).map((b: Obj) => b.value), [[2], [3], [4], null])

  const user = { id: "u1", premiumExpire: "2027-01-01T00:00:00Z", features: {}, canManage: true, weights: null, presets: { hd: { name: "HD", include: ["4k"] } } }
  keep(s, "me@example.com", user)
  assert.equal(activeFilter(keptFor(s, "me@example.com")!, NOW), undefined, "none is on until turned on here")
  turnOn(s, "u1", "hd")
  keep(s, "me@example.com", user) // read again: the choice stays
  const kept = keptFor(s, "me@example.com")!
  assert.deepEqual(activeFilter(kept, NOW), { name: "HD", include: ["4k"], exclude: [] })
  assert.equal(activeFilter(kept, Date.parse("2028-01-01")), undefined, "premium ran out")
  assert.equal(keptFor(s, "other@example.com"), undefined)
  keep(s, "me@example.com", { ...user, presets: null })
  keep(s, "me@example.com", user)
  assert.equal(activeFilter(keptFor(s, "me@example.com")!, NOW), undefined, "deleted and made again: off")
}
/* the app: Home, search and streams follow the account */
{
  const catalog = (id: string, n: string) => ({ type: "movie", id, name: n, extra: [{ name: "search" }] })
  const addons = [{ transportUrl: "https://m.test/manifest.json", manifest: { name: "M", types: ["movie"], resources: ["catalog", "meta", "stream"], catalogs: [catalog("a", "A"), catalog("b", "B"), catalog("c", "C"), catalog("d", "D")] } }]
  const movie = (id: string) => ({ id, type: "movie", name: id })
  const metas: Record<string, string[]> = { a: ["tt1", "tt2"], b: ["tt3"], c: ["tt1"], d: ["tt4"] }
  const asked: string[] = []
  const store = storage()
  let fail = false
  const env: Env = {
    via: (u) => u, api: "https://api.test", now: () => NOW,
    prefs: { load: (who) => keptFor(store, who), keep: (who, u) => { if (u) keep(store, who, u) } },
    fetch: async (url, init) => {
      const u = new URL(url), ok = (v: unknown) => new Response(JSON.stringify(v))
      asked.push(u.pathname)
      if (u.host === "api.test") {
        const method = u.pathname.slice("/api/".length)
        assert.equal(JSON.parse(String(init!.body)).authKey, "AUTH")
        if (method === "getUser") return fail ? new Response("", { status: 500 }) : ok({ result: { _id: "u1", features: { catalogWeights: true, streamPresets: true }, premiumPrefs: { catalogWeights: { board: [1, 2, 3, -4], search: [3, 1, -2, 4], streams: [1] }, streamPresets: { hd: { name: "HD", include: ["1080p"], exclude: ["cam"] } } } } })
        if (method === "addonCollectionGet") return ok({ result: { addons } })
        return ok({ result: [] })
      }
      if (u.pathname === "/manifest.json") return ok(addons[0].manifest)
      if (u.pathname.startsWith("/stream/")) return ok({ streams: [{ name: "720p", url: "https://s.test/1" }, { name: "1080p", url: "https://s.test/2" }, { name: "1080p CAM", url: "https://s.test/3" }] })
      const id = u.pathname.split("/")[3].replace(".json", "")
      return ok({ metas: metas[id].map(movie), hasMore: false })
    },
  }
  const source: Source = { id: "s", name: "Stremio", type: "stremio", login: { authKey: "AUTH", email: "me@example.com", addons: [] } }
  const app = new Stremio(source, env)
  await app.connect()
  const home = await app.items([], () => {})
  assert.deepEqual(mergeSources([{ id: "s", items: home }]).groups.movie, ["A", "B", "C"], "a title in A and C does not pull C ahead")
  assert.ok(!asked.some((p) => p.includes("/catalog/movie/d")), "a hidden catalog is not asked")
  asked.length = 0
  await app.search("x")
  assert.deepEqual(asked.map((p) => p.split("/")[3]), ["c", "a", "d"])

  const item = home.find((i) => i.sid === "movie/tt1")!
  const caps = { hevc: true, av1: true, ac3: true, eac3: true, dts: true, mkv: true }
  assert.equal((await app.streams(item, caps)).list.length, 3, "no filter is on until turned on here")
  turnOn(store, "u1", "hd")
  const got = await app.streams(item, caps)
  assert.deepEqual([got.list.map((f) => f.url), got.left.filtered], [["https://s.test/2"], 2])
  // Stremio does not say: what was kept stands
  fail = true
  await app.connect()
  assert.equal((await app.streams(item, caps)).list.length, 1)
  // signed out: nothing of the account's applies
  const out = new Stremio({ ...source, login: undefined, addons: [addons[0].transportUrl] }, env)
  await out.connect()
  assert.equal((await out.streams(item, caps)).list.length, 3)
}
console.log("stremio account: ok")
