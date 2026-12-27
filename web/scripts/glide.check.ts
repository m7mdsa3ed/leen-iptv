// node scripts/glide.check.ts  -- the gliding pill's motion: it stretches toward its target, never past it, and lands exactly
import assert from "node:assert/strict"
import { LEAD, TRAIL, asTransform, between, corner, frames, same, spring, type Rect } from "../src/lib/glide-pure.ts"

const a: Rect = { x: 0, y: 0, w: 100, h: 40 }, b: Rect = { x: 300, y: 0, w: 140, h: 40 }

assert.equal(spring(0, 200), 0)
assert.ok(spring(200, 200) > 0.985 && spring(200, 200) < 1)
for (let t = 0, was = -1; t < 600; t += 10) { const v = spring(t, 200); assert.ok(v >= was && v <= 1, "never back, never past"); was = v }

assert.deepEqual(between(a, b, 0), a)
assert.ok(same(between(a, b, 5000), b))
const mid = between(a, b, 100)
assert.ok(mid.w > b.w, "moving right it stretches: the right edge leads")
assert.ok(mid.x + mid.w <= b.x + b.w + 0.01 && mid.x >= a.x, "inside the way from one to the other")
const back = between(b, a, 100)
assert.ok(back.w > b.w && back.x >= -0.01 && back.x + back.w <= b.x + b.w + 0.01, "moving left the left edge leads")
const down = between({ x: 0, y: 0, w: 50, h: 20 }, { x: 0, y: 200, w: 50, h: 20 }, 100)
assert.ok(down.h > 20 && down.w === 50 && down.x === 0, "a column stretches only along itself")
assert.ok(LEAD < TRAIL)

const f = frames(a, b)
assert.equal(f[0].transform, asTransform(a, b))
assert.equal(f[f.length - 1].transform, "translate(300.00px, 0.00px) scale(1.0000, 1.0000)")
assert.ok(f.every((k) => !/NaN|Infinity/.test(k.transform)))
assert.ok(!/NaN|Infinity/.test(asTransform(a, { x: 0, y: 0, w: 0, h: 0 })))

// a round button's 9999px corners must not reach the panel that grows out of it (it opened as an oval)
assert.equal(corner("9999px", 42, 42), 21)
assert.equal(corner("50%", 60, 40), 20)
assert.equal(corner("26px", 400, 560), 26)
assert.equal(corner("", 400, 560), 0)
console.log("glide ok")
