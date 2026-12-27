import { useLayoutEffect, useRef } from "react"
import { useLeave } from "@/lib/motion"

/** Directly inside a dialog's root: that root closes with an animation (lib/motion.ts useLeave). Works where the dialog's component itself stays mounted and only stops
    rendering it: React lets go of what is inside before it takes the root out of the page. */
export function Leaves() {
  const me = useRef<HTMLSpanElement>(null), root = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => { root.current = me.current!.parentElement }, [])
  useLeave(root)
  return <span ref={me} hidden />
}
