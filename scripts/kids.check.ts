// node scripts/kids.check.ts  -- Kids layout pure helpers: adult keyword filter, lock filter, kid-first order, the grown-up question
import assert from "node:assert/strict"
import { canShow, checkQuiz, groupAllowed, isAdultText, isKidSafe, isLockedFor, kidScore, kidsFirst, makeQuiz, normDigits } from "../src/layouts/kids/safe.ts"
import type { Item } from "../src/lib/types.ts"

const it = (name: string, group: string, extra: Partial<Item> = {}): Item => ({ id: `s|${name}`, kind: "movie", name, group, ...extra })

// adult keywords: whole words, any case, ages, Arabic
for (const s of ["XXX Movies", "Adults Only", "|EN| ADULT", "Horror", "Porn", "18+ Channels", "+18", "Late 21 +", "أفلام للكبار", "قسم +١٨", "رعب", "NSFW clips"]) assert.ok(isAdultText(s), s)
for (const s of ["Essex Drama", "Sussex", "Gorey Town", "Kids", "Cartoons", "Movies 2018+", "Top 180", "Family", "Adulting is hard", "", undefined]) assert.ok(!isAdultText(s as string), String(s))
assert.equal(normDigits("١٨٠ ۲"), "180 2")

// item safety reads every name: own, source name, categories, genres
assert.ok(isKidSafe(it("Paw Patrol", "Kids")))
assert.ok(!isKidSafe(it("Something", "Movies", { cats: ["Movies", "XXX"] })))
assert.ok(!isKidSafe(it("Something", "Movies", { genres: ["Horror"] })))
assert.ok(!isKidSafe(it("Nice name", "Movies", { srcName: "Adult film 18+" })))

// locks: groupKey match, any merged category, kind must match, no locks = nothing hidden
const locked = ["movie||AR| Action", "series|Drama"]
assert.ok(isLockedFor(locked, it("A", "|AR| Action")))
assert.ok(isLockedFor(locked, it("A", "ar action"))) // groupKey: case and punctuation do not matter
assert.ok(isLockedFor(locked, it("A", "Kids", { cats: ["Kids", "|AR| Action"] })))
assert.ok(!isLockedFor(locked, it("A", "Drama"))) // a movie in Drama: only series|Drama is locked
assert.ok(isLockedFor(locked, it("A", "Drama", { kind: "series" })))
assert.ok(!isLockedFor([], it("A", "|AR| Action")))
assert.ok(canShow(it("Bluey", "Kids"), locked))
assert.ok(!canShow(it("Bluey", "|AR| Action"), locked))
assert.ok(!canShow(it("Scary", "Horror"), []))
assert.ok(groupAllowed(locked, "movie", "Kids"))
assert.ok(!groupAllowed(locked, "movie", "|AR| Action"))
assert.ok(!groupAllowed([], "live", "XXX 24/7"))

// kid-first order is stable
assert.equal(kidScore("Kids Movies"), 1)
assert.equal(kidScore("كرتون"), 1)
assert.equal(kidScore("Nickelodeon"), 0) // whole word: "nick" alone only
assert.equal(kidScore("Action"), 0)
assert.deepEqual(kidsFirst(["Action", "Drama", "Cartoons", "News", "Kids", "Comedy"]), ["Cartoons", "Kids", "Action", "Drama", "News", "Comedy"])
assert.deepEqual(kidsFirst([{ n: "A" }, { n: "Family" }], (x) => x.n), [{ n: "Family" }, { n: "A" }])

// the grown-up question: 3..9 x 3..9, deterministic with a seeded rand, answers in either digit script
for (let k = 0; k < 500; k++) {
  const q = makeQuiz()
  assert.ok(q.a >= 3 && q.a <= 9 && q.b >= 3 && q.b <= 9, JSON.stringify(q))
  assert.equal(q.answer, q.a * q.b)
  assert.ok(checkQuiz(q, String(q.answer)))
  assert.ok(!checkQuiz(q, String(q.answer + 1)))
}
assert.deepEqual(makeQuiz(() => 0), { a: 3, b: 3, answer: 9 })
assert.deepEqual(makeQuiz(() => 0.999999), { a: 9, b: 9, answer: 81 })
const q = { a: 7, b: 8, answer: 56 }
assert.ok(checkQuiz(q, "56"))
assert.ok(checkQuiz(q, " 5 6 "))
assert.ok(checkQuiz(q, "٥٦"))
assert.ok(checkQuiz(q, "056")) // a leading zero is still 56
assert.ok(!checkQuiz(q, ""))
assert.ok(!checkQuiz(q, "5"))
assert.ok(!checkQuiz(q, "56a"))
assert.ok(!checkQuiz(q, "-56"))

console.log("kids.check: ok")
