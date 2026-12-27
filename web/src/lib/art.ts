import { backdropAt } from "./art-pure"

const dpr = () => Math.min(2, window.devicePixelRatio || 1) // past 2 nobody sees the difference, and every picture costs memory
let k = 0
/** Screen dots per layout pixel at the 16px base: the TV draws everything 1.25 times bigger, a phone two dots to a pixel. Read once: mode and scale are set before the first paint. */
export const dots = () => (k ||= dpr() * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1))

/** A backdrop drawn across the screen. Only for a backdrop: a poster would come back cropped. */
export const fullArt = (u: string | undefined) => u && backdropAt(u, window.innerWidth * dpr())
