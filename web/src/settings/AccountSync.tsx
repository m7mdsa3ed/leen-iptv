import { useEffect, useState } from "react"
import { Clock, CornerDownLeft, Info, KeyRound, Link, Lock, LockOpen, LogOut, Plus, RefreshCw, Repeat, ShieldCheck, Trash2, TriangleAlert, UserRound } from "lucide-react"
import { focusFirst, useBackStep, useRoute } from "@/lib/nav"
import { QrCode } from "@/components/QrCode"
import { canLink, createLink, linkBase, linkUrl, pollLink, prettyCode, type TvLink } from "@/lib/sync/link"
import { useSync } from "@/lib/sync"
import { explain } from "@/lib/net"
import { logError } from "@/lib/errlog"
import { fmt, t as tn, useT } from "@/lib/i18n"
import { useProfile } from "@/lib/store"
import { Avatar } from "@/components/gtv"
import { useNotify } from "@/lib/notify"
import { ConfirmButton, Field, Group, Pill, Row, SectionCard } from "./controls"
import { closeForm, openForm } from "./form-store"
import { Leaves } from "@/components/tv/leaves"

const when = (t: number) => (t ? fmt.date(t, { dateStyle: "medium", timeStyle: "short" }) : tn("sync.never"))

/** Run an async action with a busy flag and a readable error. */
export function useAct(ctx = "Account") {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const [ok, setOk] = useState("")
  const run = async (f: () => Promise<string | void>) => {
    setBusy(true); setErr(""); setOk("")
    try { setOk((await f()) || "") } catch (e) { setErr(e instanceof TypeError ? (logError(e, { ctx }), tn("sync.err.unreachable")) : explain(e, ctx)) } finally { setBusy(false) }
  }
  return { busy, err, ok, run }
}

/** Shown when the build has no sync server configured (.env). Sync is configured by whoever builds the app, not by each user. */
function NotAvailable() {
  const t = useT()
  return (
    <SectionCard title={t("sync.na.title")} description={t("sync.na.desc")}>
      {import.meta.env.DEV && <p className="text-sm text-muted-foreground">{t("sync.na.dev")}</p>}
    </SectionCard>
  )
}

/** The ways to sign in, in the TV app's order and words (tv/crates/leen/src/screens/account.rs, `WAYS` and the forms). */
const WAYS = [["phone", "sync.link.button", Link], ["signin", "sync.emailPassword", KeyRound], ["create", "sync.createAccount", Plus], ["code", "sync.useCode", CornerDownLeft], ["forgot", "sync.forgot", Info]] as const

const email = () => ({ label: tn("sync.email"), placeholder: "you@example.com", type: "email" as const })
const password = (label = tn("sync.password")) => ({ label, secret: true })
const signedIn = () => tn("sync.signedIn")

function openWay(s: ReturnType<typeof useSync>, way: (typeof WAYS)[number][0]) {
  if (way === "phone") return openForm({ title: tn("sync.link.button"), intro: tn("sync.link.intro"), fields: [], body: <PhoneSignIn /> })
  if (way === "signin") return openForm({
    title: tn("sync.signIn"), intro: tn("sync.signIn.intro"), submit: tn("sync.signIn"), fields: [email(), password()],
    run: async ([e, pw]) => { await s.signInPassword(e, pw); return signedIn() },
  })
  if (way === "create") return openForm({
    title: tn("sync.create.title"), intro: tn("sync.create.intro"), submit: tn("sync.createAccount"), fields: [email(), password(), password(tn("sync.confirmPassword"))],
    run: async ([e, pw, again]) => {
      if (pw.length < 8) throw new Error(tn("sync.err.short"))
      if (pw !== again) throw new Error(tn("sync.err.mismatch"))
      await s.signUp(e, pw)
      return signedIn()
    },
  })
  if (way === "code") return openForm({
    title: tn("sync.code.title"), intro: tn("sync.codeNote"), submit: tn("sync.sendCode"), fields: [email()],
    run: async ([e]) => {
      await s.signInOtpSend(e)
      return { title: tn("sync.code.enter"), intro: tn("sync.code.hint"), submit: tn("sync.verify"), fields: [{ label: tn("sync.code"), placeholder: "123456" }], run: async ([code]) => { await s.signInOtpVerify(e, code); return signedIn() } }
    },
  })
  openForm({
    title: tn("sync.forgot"), intro: tn("sync.forgot.intro"), submit: tn("sync.sendReset"), fields: [email()],
    run: async ([e]) => { await s.sendReset(e); return tn("sync.resetSent") },
  })
}

/** TV side of "sign in with your phone": shows a QR code AND a short code; the session arrives once the phone approves. */
function PhoneSignIn() {
  const t = useT()
  const adopt = useSync().adoptSession
  const [link, setLink] = useState<TvLink | null>(null)
  const [err, setErr] = useState(""), [round, setRound] = useState(0)
  useEffect(() => {
    let live = true, timer = 0
    setLink(null); setErr("")
    void (async () => {
      try {
        const l = await createLink()
        if (!live) return
        setLink(l)
        const t0 = Date.now()
        const tick = async () => {
          if (!live) return
          if (Date.now() - t0 > 10 * 60_000) return void setErr(t("sync.link.expired"))
          try {
            const ses = await pollLink(l)
            if (ses) { await adopt(ses); closeForm(); useNotify.getState().push({ title: signedIn() }); return }
          } catch (e) { logError(e, { level: "warn", ctx: "Phone sign-in: poll" }) } // transient: keep polling
          timer = window.setTimeout(tick, 2000)
        }
        void tick()
      } catch (e) { if (live) setErr(explain(e, "Phone sign-in")) }
    })()
    return () => { live = false; clearTimeout(timer) }
  }, [round]) // eslint-disable-line react-hooks/exhaustive-deps
  const base = linkBase()
  return (
    <div className="flex flex-col items-start gap-6">
      {link && (
        <div className="flex flex-wrap items-center gap-8 md:flex-nowrap md:gap-12">
          {base && <QrCode value={linkUrl(link.code)} label={t("sync.link.qr")} className="size-48 md:size-[17rem]" />}
          <div className="flex min-w-0 flex-col items-start gap-4">
            <p className="text-base text-muted-foreground md:text-xl">{base ? t("sync.link.orCode", { url: base.replace(/^https?:\/\//, "") + "/#/link" }) : t("sync.link.noBase")}</p>
            <div dir="ltr" className="whitespace-nowrap text-6xl font-bold tracking-wide md:text-[5.2rem]">{prettyCode(link.code)}</div>
            <div className="flex items-center gap-3 text-muted-foreground"><div className="size-5 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />{t("sync.link.waiting")}</div>
          </div>
        </div>
      )}
      {!link && !err && <div role="status" className="text-base text-muted-foreground">{t("common.loading")}</div>}
      {err && <p role="alert" className="text-base text-destructive md:text-xl">{err}</p>}
      <Pill data-autofocus="" onClick={() => setRound(round + 1)}><RefreshCw />{t("sync.link.newCode")}</Pill>
    </div>
  )
}

/** The ways to sign in; each opens a page of its own, as on the TV. */
export function SignIn() {
  const t = useT()
  const s = useSync()
  if (s.recovering) return <SetNewPassword />
  return (
    <SectionCard title={t("sync.signIn.title")} description={t("sync.signIn.desc")}>
      <div data-nav-group className="flex flex-wrap gap-3">
        {WAYS.filter(([w]) => w !== "phone" || canLink()).map(([w, label, Icon], i) => <Pill key={w} variant={i === 0 ? "primary" : "ghost"} onClick={() => openWay(s, w)}><Icon />{t(label)}</Pill>)}
      </div>
    </SectionCard>
  )
}

/** Wherever the user is when a password-reset link brings them back, ask for the new password (App renders this once). */
export function RecoveryGate() {
  const s = useSync()
  useBackStep(s.recovering, s.cancelRecovery, true)
  useEffect(() => { if (s.recovering) requestAnimationFrame(focusFirst) }, [s.recovering])
  if (!s.recovering) return null
  return (
    <div data-modal role="dialog" aria-modal="true" className="m-fade fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
      <Leaves />
      <div className="m-pop w-full max-w-[34rem]"><SetNewPassword /></div>
    </div>
  )
}

/** Shown after opening a password-reset email link on this device. */
export function SetNewPassword() {
  const t = useT()
  const s = useSync()
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState("")
  const a = useAct()
  const err = pw && pw.length < 8 ? t("sync.err.short") : pw2 && pw !== pw2 ? t("sync.err.mismatch") : undefined
  return (
    <SectionCard title={t("sync.newPassword.title")} description={t("sync.newPassword.desc")}>
      <Field label={t("sync.password")} type="password" dir="ltr" value={pw} onChange={setPw} hint={t("sync.hint.password")} data-autofocus="" />
      <Field label={t("sync.confirmPassword")} type="password" dir="ltr" value={pw2} onChange={setPw2} error={err} />
      <div data-nav-group className="flex flex-wrap gap-2">
        <Pill variant="primary" disabled={a.busy || pw.length < 8 || pw !== pw2} onClick={() => a.run(() => s.setNewPassword(pw))}>{t("sync.newPassword.save")}</Pill>
        <Pill variant="ghost" onClick={s.cancelRecovery}>{t("common.cancel")}</Pill>
      </div>
      {a.err && <p role="alert" className="text-sm text-destructive">{a.err}</p>}
    </SectionCard>
  )
}

/** Whose favorites and history this device shows. The photo, the PIN and the history are on the Who's watching page. */
function ProfileRows() {
  const t = useT()
  const p = useProfile()
  const reset = useRoute((s) => s.reset)
  if (!p) return null
  return (
    <Group title={t("sync.profile")}>
      <Row label={<span className="flex items-center gap-3"><Avatar name={p.name} color={p.color} photo={p.photo} icon={p.icon} className="size-9 text-sm" /><bdi>{p.name}</bdi></span>} description={t("sync.profile.desc")}><Pill onClick={() => reset("profiles")}><Repeat />{t("sync.profile.switch")}</Pill></Row>
    </Group>
  )
}

function SignedIn() {
  const t = useT()
  const s = useSync()
  const b = useAct()
  const st = s.status
  const say = (title: string) => useNotify.getState().push({ title })
  const passphrase = () => openForm({
    title: tn("sync.pass.title"), intro: tn("sync.pass.intro"), submit: tn("sync.pass.save"), fields: [password(tn("sync.pass.title"))],
    run: async ([p]) => { await s.setPassphrase(p, true); return tn("sync.enc.enabled") },
  })
  return (
    <>
      <Group title={t("sync.account")}>
        <Row icon={UserRound} label={<bdi>{s.session?.email}</bdi>} bad={st.state === "error"} description={st.state === "syncing" ? t("sync.syncing") : st.state === "error" ? st.error : t("sync.lastSynced", { when: when(st.lastSyncAt) })}>
          <Pill variant="primary" disabled={st.state === "syncing"} onClick={() => void s.syncNow()}><RefreshCw />{t("sync.syncNow")}</Pill>
        </Row>
        <Row icon={LogOut} tone="plain" label={t("sync.signOutDevice")} description={t("sync.signOutDevice.desc")}><Pill onClick={() => { void s.signOut(); say(t("sync.signedOut")) }}><LogOut />{t("sync.signOut")}</Pill></Row>
      </Group>
      <ProfileRows />
      <Group title={t("sync.enc.title")}>
        {s.hasPassphrase
          ? <Row icon={ShieldCheck} tone="ok" label={t("sync.enc.is")} description={t("sync.enc.on")}><Pill onClick={s.clearPassphrase}><KeyRound />{t("sync.pass.forget")}</Pill></Row>
          : !s.canEncrypt
            ? <Row icon={LockOpen} label={t("sync.enc.isNot")} description={t("sync.enc.needsHttpsPage")} />
            : (
              <Row icon={st.needPass ? Lock : LockOpen} tone={st.needPass ? "bad" : "accent"} label={t(st.needPass ? "sync.enc.is" : "sync.enc.isNot")} description={t(st.needPass ? "sync.enc.needPass" : "sync.enc.warn")} bad={st.needPass}>
                <Pill onClick={passphrase}><KeyRound />{t(st.needPass ? "sync.pass.enter" : "sync.pass.set")}</Pill>
              </Row>
            )}
      </Group>
      <Group title={t("sync.cloud.title")}>
        <Row icon={Trash2} tone="plain" label={t("sync.cloud.delete")} description={b.err || t("sync.cloud.delete.desc")} bad={!!b.err}>
          <ConfirmButton disabled={b.busy} confirmLabel={<><TriangleAlert />{t("sync.cloud.confirm")}</>} onConfirm={() => b.run(async () => { await s.deleteCloudData(); say(t("sync.cloud.deleted")) })}>
            {b.busy ? <><Clock />{t("sync.cloud.deleting")}</> : <><Trash2 />{t("common.delete")}</>}
          </ConfirmButton>
        </Row>
      </Group>
    </>
  )
}

export default function AccountSync() {
  const s = useSync()
  return <div className="flex flex-col gap-4">{!s.configured ? <NotAvailable /> : s.session ? <SignedIn /> : <SignIn />}{!s.session && <ProfileRows />}</div>
}
