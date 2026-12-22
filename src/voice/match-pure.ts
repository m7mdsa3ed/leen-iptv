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
/** The word of a name most likely to be right when the whole is not. */
export const longest = (s: string) => wordsOf(s).reduce((a, w) => (w.length > a.length ? w : a), "")
