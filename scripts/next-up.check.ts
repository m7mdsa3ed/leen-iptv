// node scripts/next-up.check.ts - the episode a show goes on with
import assert from "node:assert/strict"
import { nextUp } from "../src/lib/progress-pure.ts"

const show = (...codes: string[]) => codes.map((id) => ({ season: Number(id.split("x")[0]), item: { id } }))
const eps = show("0x1", "1x1", "1x2", "2x1", "2x2")
const at = (progress: Parameters<typeof nextUp>[1]) => eps[nextUp(eps, progress)].item.id
const part = (t: number) => ({ pos: 300, dur: 1000, t }), done = (t: number) => ({ pos: 1000, dur: 1000, t })

assert.equal(nextUp([], {}), 0)
assert.equal(at({}), "1x1", "the first one, not a special")
assert.equal(at({ "1x2": part(5) }), "1x2")
assert.equal(at({ "1x1": part(9), "2x1": part(5) }), "1x1", "played last, not furthest")
assert.equal(at({ "1x2": done(5) }), "2x1", "on into the next season")
assert.equal(at({ "0x1": part(9) }), "1x1", "a special says nothing about the show")
// a season marked at once: every episode carries the same moment
assert.equal(at({ "1x1": done(7), "1x2": done(7) }), "2x1")
assert.equal(at({ "1x1": done(1), "1x2": done(1), "2x1": done(1), "2x2": done(9) }), "1x1", "all of it: from the start")
assert.equal(at({ "1x2": done(1), "2x1": done(1), "2x2": done(9) }), "1x1", "the end reached: what was left out")
assert.equal(nextUp(show("0x1", "0x2"), { "0x1": done(3) }), 1, "nothing but specials: they count")

console.log("next-up ok")
