import { fold } from "../lib/i18n/pure.ts"

/** A word without the plural that a spoken name adds or drops ("beIN Sports"). */
const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)
export const wordsOf = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem)

/** How far a folded name is from what was asked for: 0 the same, 1 starts with it, 2 holds it, 3 holds all its words; -1 = something else.
 *  `q` = the folded query, `words` = wordsOf(query). */
export function distance(name: string, q: string, words: string[]): number {
  if (name === q) return 0
  const at = name.indexOf(q)
  if (at >= 0) return at ? 2 : 1
  return words.length && words.every((w) => name.includes(w)) ? 3 : -1
}
/* What is typed into a search box or a list's filter: the same rule as tv/crates/leen-core/src/find.rs. */
/** A name as it is compared: folded, every run of punctuation one space. */
export const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()
export type Wanted = { q: string; tight: string; words: string[] }
export function wanted(query: string): Wanted | null {
  const q = plain(query)
  return q ? { q, tight: q.replaceAll(" ", ""), words: q.split(" ") } : null
}
/** How well `name` (plain; `tight` = without its spaces) answers: 0 the same, 1 starts with it, 2 holds it, 3 holds all its
 *  words, 4 only with the spaces left out; -1 = no. A year among other words may be the title's own instead of in its name. */
export function rank(name: string, tight: string, w: Wanted, year?: number): number {
  const d = distance(name, w.q, w.words)
  if (d === 0 || tight === w.tight) return 0
  if (d === 1 || tight.startsWith(w.tight)) return 1
  if (d >= 0) return d
  if (year) {
    const rest = w.words.filter((x) => x !== String(year))
    if (rest.length && rest.length < w.words.length && rest.every((x) => name.includes(x))) return 3
  }
  return tight.includes(w.tight) ? 4 : -1
}

/** The word of a name most likely to be right when the whole is not. */
export const longest = (s: string) => wordsOf(s).reduce((a, w) => (w.length > a.length ? w : a), "")
