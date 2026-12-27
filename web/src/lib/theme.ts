import { useEffect } from "react"
import { isTv } from "@/lib/device"
import { useApp } from "@/lib/store"

export type Theme = "system" | "dark" | "light"

/** TVs have no light/dark preference, so "system" means dark there. */
const resolve = (t: Theme, prefersDark: boolean) => t === "dark" || (t === "system" && (isTv || prefersDark))

/** Keeps <html class="dark"> and the browser theme-color in sync with the Language and look page (`#/settings/appearance`). index.html does the pre-paint pass. */
export function useTheme() {
  const theme = useApp((s) => s.settings.theme)
  const color = useApp((s) => s.settings.colorTheme) ?? "default"
  const layout = useApp((s) => s.settings.layout)
  useEffect(() => { document.documentElement.dataset.theme = color }, [color])
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      const dark = resolve(theme, q.matches)
      document.documentElement.classList.toggle("dark", dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--background").trim() || (dark ? "#0e0f11" : "#f4f5f7")) // the page's own ground: an installed phone app paints its status bar with it
    }
    apply()
    q.addEventListener("change", apply)
    return () => q.removeEventListener("change", apply)
  }, [theme, color, layout])
}

/** Whether the resolved mode is dark (for previews). */
export function useIsDark() {
  const theme = useApp((s) => s.settings.theme)
  return resolve(theme, matchMedia("(prefers-color-scheme: dark)").matches)
}
