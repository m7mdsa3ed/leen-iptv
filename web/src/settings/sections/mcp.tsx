import { useEffect, useState } from "react"
import { Copy, KeyRound, Monitor, UserRound } from "lucide-react"
import { Pill, Row, SectionCard } from "../controls"
import { openSection } from "../open"
import { useT } from "@/lib/i18n"
import { useApp } from "@/lib/store"
import { syncNow, useSync } from "@/lib/sync"

/** As the TV makes one (tv/crates/leen/src/mcp.rs, `new_token`). */
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, "0")).join("").match(/.{4}/g)!.join("-")

/** The TVs' MCP servers. A browser cannot run one: this switches each TV's on and off and shows where it is, through the account. */
export function McpCard() {
  const t = useT()
  const { session, status } = useSync()
  const devices = useApp((s) => s.settings.mcpDevices)
  const access = useApp((s) => s.settings.mcpAccess)
  const setSettings = useApp((s) => s.setSettings)
  const [copied, setCopied] = useState<{ what: string; ok: boolean } | null>(null)
  const poll = !!session && status.state !== "error" && !status.needPass

  // what the TV says (its address) arrives while this is open
  useEffect(() => {
    if (!poll) return
    void syncNow()
    const timer = window.setInterval(() => { if (!document.hidden) void syncNow() }, 10000)
    return () => clearInterval(timer)
  }, [poll])

  const set = (id: string, on: boolean, token: string) => {
    setSettings({ mcpAccess: { ...access, [id]: { on, token } } })
    void syncNow()
  }
  const copy = (what: string, text: string) => void navigator.clipboard.writeText(text).then(() => setCopied({ what, ok: true }), () => setCopied({ what, ok: false }))
  const copyPill = (what: string, text: string, label: string) => (
    <Pill onClick={() => copy(what, text)}><Copy />{copied?.what === what ? t(copied.ok ? "settings.ask.mcp.copied" : "settings.ask.mcp.notCopied") : label}</Pill>
  )
  const list = Object.entries(devices ?? {})

  return (
    <SectionCard>
      {!session || !list.length ? (
        <Row icon={Monitor} label={t("settings.ask.mcp")} description={t(session ? "settings.ask.mcp.none" : "settings.ask.mcp.signIn")}>
          {!session && <Pill onClick={() => openSection("account")}><UserRound />{t("settings.open")}</Pill>}
        </Row>
      ) : list.map(([id, d]) => {
        const a = access?.[id]
        const on = !!a?.on
        return (
          <Row key={id} icon={Monitor} label={`${t("settings.ask.mcp")} · ${d.name}`}
            description={!on ? t("settings.ask.mcp.off") : d.url ? <span className="select-text break-all">{d.url} · token {a.token}</span> : t("settings.ask.mcp.waiting")}>
            {on && d.url && !!navigator.clipboard && <>{copyPill(`url/${id}`, d.url, t("settings.ask.mcp.copyUrl"))}{copyPill(`token/${id}`, a.token, t("settings.ask.mcp.copyToken"))}</>}
            {on && <Pill onClick={() => set(id, true, newToken())}><KeyRound />{t("settings.ask.mcp.newToken")}</Pill>}
            <Pill onClick={() => set(id, !on, a?.token || newToken())}>{t(on ? "settings.turnOff" : "settings.turnOn")}</Pill>
          </Row>
        )
      })}
    </SectionCard>
  )
}
