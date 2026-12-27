import { useRef, useState } from "react"
import { ArrowUpRight, Bookmark, Download, Image, Trash2, TriangleAlert } from "lucide-react"
import { ConfirmButton, Group, OpenRow, Pill, Row } from "./controls"
import { exportFixes, mergeFixes, parseFixes } from "@/lib/fixes-pure"
import { fmt, useT } from "@/lib/i18n"
import { useNotify } from "@/lib/notify"
import { useApp } from "@/lib/store"

/** The titles and logos matched by hand: how many, and the `leen-matches.json` file they go out and come in with. `clear`: they can all be removed too. */
export function FixFile({ clear, plain, onSay }: { clear?: boolean; plain?: boolean; onSay?: (said: { text: string; bad: boolean }) => void }) {
  const t = useT()
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const [msg, setMsg] = useState("")
  const file = useRef<HTMLInputElement>(null)
  const nLogo = Object.keys(settings.logoMatch ?? {}).length, nMeta = Object.keys(settings.metaMatch ?? {}).length
  const say = (text: string, bad = false) => (onSay ? onSay({ text, bad }) : setMsg(text))
  const exportFile = () => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([exportFixes(settings)], { type: "application/json" }))
    a.download = "leen-matches.json"
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importFile = async (f: File | undefined) => {
    if (!f) return
    const add = parseFixes(await f.text())
    if (!add) return say(t("settings.fixes.importBad"), true)
    const m = mergeFixes(settings, add)
    setSettings({ logoMatch: Object.keys(m.logoMatch).length ? m.logoMatch : undefined, metaMatch: Object.keys(m.metaMatch).length ? m.metaMatch : undefined })
    say(t("settings.fixes.imported", { logos: fmt.number(Object.keys(add.logoMatch).length), titles: fmt.number(Object.keys(add.metaMatch).length) }))
  }
  const buttons = (
    <>
      <Pill onClick={exportFile}><ArrowUpRight />{t("settings.fixes.export")}</Pill>
      <Pill onClick={() => file.current?.click()}><Download />{t("settings.fixes.import")}</Pill>
      {clear && (nLogo > 0 || nMeta > 0) && (
        <ConfirmButton confirmLabel={<><TriangleAlert />{t("settings.sources.removeConfirm")}</>} onConfirm={() => { setSettings({ logoMatch: undefined, metaMatch: undefined }); useNotify.getState().push({ title: t("settings.fixes.cleared") }) }}>
          <Trash2 />{t("settings.fixes.clear")}
        </ConfirmButton>
      )}
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = "" }} />
    </>
  )
  const counts = { logos: fmt.number(nLogo), titles: fmt.number(nMeta) }
  // Fix matches: one quiet line with the two buttons at its end
  if (plain) return (
    <div data-nav-group className="flex flex-wrap items-center gap-3">
      <span role="status" className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">{msg || t("settings.fixes.mine", counts)}</span>
      {buttons}
    </div>
  )
  return <Row icon={Bookmark} label={t("settings.fixes.count", counts)} description={t("settings.fixes.file")}>{buttons}</Row>
}

/** Settings > Metadata: the fixes, and the way to Fix matches. */
export function YourFixes() {
  const t = useT()
  const waiting = useApp((s) => Object.keys(s.settings.unmatched ?? {}).length)
  const [said, setSaid] = useState<{ text: string; bad: boolean }>()
  return (
    <>
      <Group title={t("settings.fixes.yours")}>
        <FixFile clear onSay={setSaid} />
        <OpenRow to="fixes" icon={Image} tone="ok" label={t("settings.sec.fixes")} description={t("settings.fixes.waiting", { n: fmt.number(waiting) })} />
      </Group>
      {said && <p role="status" className={`px-1 text-sm ${said.bad ? "text-destructive" : "text-[#2f7a55] dark:text-[#5fbf8f]"}`}>{said.text}</p>}
    </>
  )
}
