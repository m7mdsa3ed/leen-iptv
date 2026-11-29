// Kids layout, pure helpers (no '@/' imports, no DOM) so `node scripts/kids.check.ts` can run them.
// 1. what a child profile may see: nothing in a locked category, nothing whose names say it is for adults (best effort);
// 2. the grown-up question asked before Settings / switching profile when the profile has no PIN.
import type { Item, Kind } from "../../lib/types.ts"
import { catsOf, findLock } from "../../lib/merge-pure.ts"

/** Arabic-Indic and Persian digits -> Latin, so "+١٨" reads like "+18" and a typed answer in either script is checked the same. */
export const normDigits = (s: string) => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))

// whole words only: "Essex", "Gorey" or "Sussex" must not match
const WORDS = ["adult", "adults", "xxx", "porn", "porno", "erotic", "erotica", "sex", "sexy", "nsfw", "playboy", "hustler", "horror", "slasher", "gore", "r18", "18plus", "uncensored"]
const LATIN = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${WORDS.join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu")
// "18+", "+18", "21 +" (not "2018+": the age must not be the end of a longer number)
const AGE = /(?:^|[^\p{N}])(?:\+\s?(?:18|21)(?!\p{N})|(?:18|21)\s?\+)/u
const ARABIC = ["للكبار", "كبار فقط", "اباحي", "إباحي", "جنس", "جنسي", "سكس", "رعب"]

/** True when a title / category name says it is adult or horror content. Best effort: provider names only, no ratings. */
export function isAdultText(s: string | undefined): boolean {
  if (!s) return false
  const v = normDigits(s)
  return LATIN.test(v) || AGE.test(v) || ARABIC.some((w) => v.includes(w))
}

/** Every name an item is known by: its own, the source's, its categories, its genres. */
const namesOf = (i: Item) => [i.name, i.srcName, i.group, i.origGroup, ...catsOf(i), ...(i.genres ?? [])]

const safeCache = new WeakMap<Item, boolean>() // catalog items are stable objects: each is read once, not on every render of a big grid
/** No name of the item reads as adult content. */
export function isKidSafe(i: Item): boolean {
  let v = safeCache.get(i)
  if (v === undefined) safeCache.set(i, (v = !namesOf(i).some(isAdultText)))
  return v
}

/** The item sits in a category the profile locked (any of its merged categories counts: stricter than the open-time check, never looser).
    Locks are honoured whether or not the profile still has a PIN, so a removed PIN never reveals what was locked. */
export const isLockedFor = (locked: readonly string[], i: Item) =>
  locked.length > 0 && [i.group, i.origGroup, ...catsOf(i)].some((c) => !!c && !!findLock(locked as string[], i.kind, c))

/** A child profile may see and open this item. */
export const canShow = (i: Item, locked: readonly string[]) => !isLockedFor(locked, i) && isKidSafe(i)

/** A category chip / rail may be shown. */
export const groupAllowed = (locked: readonly string[], kind: Kind, g: string) => !findLock(locked as string[], kind, g) && !isAdultText(g)

const KIDDY = /(?:^|[^\p{L}])(?:kid|kids|child|children|cartoon|cartoons|toon|toons|anime|animation|animated|family|junior|disney|pixar|nick|baby)(?=$|[^\p{L}])|أطفال|اطفال|كرتون|كارتون|رسوم|عائلي/iu
/** 1 for a category / channel that sounds made for children, else 0: kid-friendly rows and chips are listed first. */
export const kidScore = (s: string | undefined) => (s && KIDDY.test(s) ? 1 : 0)
/** `list` with kid-sounding names first; otherwise the order is kept (stable). */
export const kidsFirst = <T,>(list: readonly T[], name: (x: T) => string | undefined = (x) => String(x)) =>
  list.map((x, i) => [x, kidScore(name(x)), i] as const).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([x]) => x)

/** The grown-up question: a times table a young child cannot answer yet, a grown-up at a glance (3..9 x 3..9). */
export type Quiz = { a: number; b: number; answer: number }
export function makeQuiz(rand: () => number = Math.random): Quiz {
  const n = () => 3 + Math.min(6, Math.floor(rand() * 7))
  const a = n(), b = n()
  return { a, b, answer: a * b }
}
/** The typed answer (Latin or Arabic-Indic digits, spaces ignored) is right. */
export const checkQuiz = (q: Quiz, input: string) => { const v = normDigits(input).replace(/\s+/g, ""); return /^\d{1,3}$/.test(v) && Number(v) === q.answer }
