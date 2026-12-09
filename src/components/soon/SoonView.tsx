"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { universities } from "@/lib/universities";
import { ContributeForm } from "../contribute/ContributeForm";
import { Logo } from "../Logo";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice, SelectField, TextField } from "../ui/Field";

/** The public number is shown only once it is big enough to be proud of. */
const SHOW_COUNT_FROM = 10;
const YEARS = ["prep", "1", "2", "3", "4"] as const;
const YEAR_KEY: Record<(typeof YEARS)[number], MessageKey> = { prep: "auth.year.prep", "1": "auth.year.1", "2": "auth.year.2", "3": "auth.year.3", "4": "auth.year.4" };

/** /soon/ : the "Coming soon" page. Students leave an email; the admin panel shows the count. */
export function SoonView() {
  const { t, locale } = useI18n();
  const [email, setEmail] = useState("");
  const [uni, setUni] = useState("");
  const [year, setYear] = useState("");
  const [trap, setTrap] = useState(""); // hidden field: real people never fill it
  const [err, setErr] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const opened = useRef(Date.now());

  useEffect(() => {
    void getSupabase()?.rpc("waitlist_count").then(({ data }) => { if (typeof data === "number") setCount(data); });
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const mail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setErr("auth.error.email");
    setErr(null);
    if (trap || Date.now() - opened.current < 1500) return setDone(true); // looks like a bot: pretend, store nothing
    const sb = getSupabase();
    if (!sb) return setErr("auth.error.notConfigured");
    setBusy(true);
    const ref = new URLSearchParams(window.location.search).get("ref")?.trim().slice(0, 60) || null; // ?ref=instagram tells you where people came from
    const { error } = await sb.from("waitlist").insert({
      email: mail, university: uni.trim() || null, academic_year: year || null, locale, source: ref,
    });
    setBusy(false);
    // A repeated email counts as success too, so nobody can use this form to find out who is on the list.
    if (error && error.code !== "23505") return setErr("auth.error.generic");
    setDone(true);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/soon/`); setCopied(true); } catch { /* ignore */ }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10 md:py-16">
      <header className="flex flex-col items-center gap-4 text-center">
        <Chip variant="solid">{t("wl.badge")}</Chip>
        <Logo variant="mark" size="lg" />
        <h1 className="text-h1 md:text-display">{t("wl.title")}</h1>
        <p className="max-w-lg text-h3 text-muted">{t("wl.sub")}</p>
        {count !== null && count >= SHOW_COUNT_FROM && <Chip>{t("wl.count", { n: count })}</Chip>}
      </header>

      {done ? (
        <div className="flex flex-col items-center gap-4 border-2 border-fg bg-bg p-8 text-center" role="status">
          <DashedCube /><h2 className="text-h2">{t("wl.doneTitle")}</h2><p className="text-muted">{t("wl.doneText")}</p>
          <Button variant="secondary" onClick={copy}>{copied ? t("view.copied") : t("wl.copy")}</Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4 border-2 border-fg bg-bg p-5">
          <TextField label={t("auth.email")} type="email" dir="ltr" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err === "auth.error.email" ? t(err) : null} />
          <TextField label={`${t("auth.university")} (${t("wl.optional")})`} list="wl-unis" autoComplete="off" value={uni} onChange={(e) => setUni(e.target.value)} />
          <datalist id="wl-unis">{universities.map((u) => <option key={u} value={u} />)}</datalist>
          <SelectField label={`${t("auth.year")} (${t("wl.optional")})`} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">{t("auth.yearPick")}</option>
            {YEARS.map((y) => <option key={y} value={y}>{t(YEAR_KEY[y])}</option>)}
          </SelectField>
          {/* Honeypot: invisible to people and screen readers, bots fill it */}
          <div aria-hidden="true" className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
            <label>Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
          </div>
          {err && err !== "auth.error.email" && <Notice>{t(err)}</Notice>}
          <Button type="submit" className="w-full" aria-busy={busy}>{busy ? t("wl.sending") : t("wl.submit")}</Button>
          <p className="text-center text-small text-muted">{t("wl.privacy")}</p>
        </form>
      )}

      <ul className="grid gap-3 md:grid-cols-3">
        {(["home.how1", "home.how2", "home.how3"] as const).map((k) => (
          <li key={k} className="space-y-1 border-2 border-dashed border-muted p-4">
            <h2 className="font-bold">{t(`${k}.title` as MessageKey)}</h2>
            <p className="text-small text-muted">{t(`${k}.text` as MessageKey)}</p>
          </li>
        ))}
      </ul>

      <section className="space-y-4" aria-labelledby="ct-h">
        <h2 id="ct-h" className="border-b-2 border-fg pb-2 text-h2">{t("ct.title")}</h2>
        <p className="text-muted">{t("ct.intro")}</p>
        <ContributeForm />
      </section>
    </div>
  );
}
