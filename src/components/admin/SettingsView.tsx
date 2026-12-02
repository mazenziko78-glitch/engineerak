"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { SETTINGS_COLS, type SiteSettings } from "@/lib/settings";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, TextAreaField, TextField } from "../ui/Field";

const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toDateInput = (iso: string | null) => (iso ? toLocalInput(iso).slice(0, 10) : "");

/** A real switch: button with role="switch", labelled, and shown as text (ON / OFF) as well as colour. */
function Switch({ on, onChange, label, help }: { on: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <span id={`sw-${label}`} className="font-semibold">{label}</span>
        <button type="button" role="switch" aria-checked={on} aria-labelledby={`sw-${label}`} onClick={() => onChange(!on)}
          className={`inline-flex min-h-11 min-w-20 items-center justify-center border-2 border-fg px-3 font-bold ${on ? "bg-orange text-ink" : "bg-bg text-fg"}`}>
          {on ? t("admin.on") : t("admin.off")}
        </button>
      </div>
      {help && <p className="text-small text-muted">{help}</p>}
    </div>
  );
}

/** Site settings (single row): maintenance mode, announcement bar, free period, sign-ups. Only admins can write (RLS). */
export function SettingsView() {
  const { t } = useI18n();
  const [s, setS] = useState<SiteSettings | null>(null);
  const [eta, setEta] = useState("");
  const [free, setFree] = useState("");
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [msg, setMsg] = useState<"saved" | "error" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setStatus("error"); return; }
    void sb.from("site_settings").select(SETTINGS_COLS).eq("id", 1).maybeSingle().then(({ data, error }) => {
      if (error || !data) return setStatus("error");
      const row = data as SiteSettings;
      setS(row); setEta(toLocalInput(row.maintenance_eta)); setFree(toDateInput(row.free_until)); setStatus("ok");
    });
  }, []);

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error" || !s) return <Notice>{t("lib.error")}</Notice>;
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => { setMsg(null); setS((x) => (x ? { ...x, [k]: v } : x)); };

  async function save() {
    const sb = getSupabase();
    if (!sb || !s || busy) return;
    setBusy(true);
    const { error } = await sb.from("site_settings").update({
      ...s,
      maintenance_eta: eta ? new Date(eta).toISOString() : null,
      free_until: free ? new Date(`${free}T23:59:59`).toISOString() : null,
      announcement_text_en: s.announcement_text_en?.trim() || null,
      announcement_text_ar: s.announcement_text_ar?.trim() || null,
      announcement_url: s.announcement_url?.trim() || null,
    }).eq("id", 1);
    setBusy(false);
    setMsg(error ? "error" : "saved");
  }

  const box = "space-y-4 border-2 border-fg bg-bg p-4 md:p-5";
  const h = "border-b-2 border-fg pb-2 text-h3";
  return (
    <div className="max-w-3xl space-y-6">
      <section className={box}>
        <h2 className={h}>{t("admin.settings.maintenance")}</h2>
        <Switch on={s.maintenance_on} onChange={(v) => set("maintenance_on", v)} label={t("admin.settings.maintenance")} help={t("admin.settings.maintenanceHelp")} />
        {s.maintenance_on && <Notice>{t("admin.settings.warnOn")}</Notice>}
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={t("admin.settings.titleEn")} dir="ltr" value={s.maintenance_title_en} onChange={(e) => set("maintenance_title_en", e.target.value)} />
          <TextField label={t("admin.settings.titleAr")} dir="rtl" value={s.maintenance_title_ar} onChange={(e) => set("maintenance_title_ar", e.target.value)} />
          <TextAreaField label={t("admin.settings.msgEn")} dir="ltr" value={s.maintenance_message_en} onChange={(e) => set("maintenance_message_en", e.target.value)} />
          <TextAreaField label={t("admin.settings.msgAr")} dir="rtl" value={s.maintenance_message_ar} onChange={(e) => set("maintenance_message_ar", e.target.value)} />
        </div>
        <TextField label={t("admin.settings.eta")} type="datetime-local" dir="ltr" value={eta} onChange={(e) => { setMsg(null); setEta(e.target.value); }} />
      </section>

      <section className={box}>
        <h2 className={h}>{t("admin.settings.soonOnly")}</h2>
        <Switch on={s.soon_only} onChange={(v) => set("soon_only", v)} label={t("admin.settings.soonOnly")} help={t("admin.settings.soonHelp")} />
        {s.soon_only && <Notice>{t("admin.settings.warnSoon")}</Notice>}
      </section>

      <section className={box}>
        <h2 className={h}>{t("admin.settings.announcement")}</h2>
        <Switch on={s.announcement_on} onChange={(v) => set("announcement_on", v)} label={t("admin.settings.announcement")} />
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={t("admin.settings.annTextEn")} dir="ltr" value={s.announcement_text_en ?? ""} onChange={(e) => set("announcement_text_en", e.target.value)} />
          <TextField label={t("admin.settings.annTextAr")} dir="rtl" value={s.announcement_text_ar ?? ""} onChange={(e) => set("announcement_text_ar", e.target.value)} />
        </div>
        <TextField label={t("admin.settings.annUrl")} dir="ltr" placeholder="https://… or /drawings/" value={s.announcement_url ?? ""} onChange={(e) => set("announcement_url", e.target.value)} />
      </section>

      <section className={box}>
        <h2 className={h}>{t("admin.settings.freeUntil")}</h2>
        <TextField label={t("admin.settings.freeUntil")} type="date" dir="ltr" value={free} onChange={(e) => { setMsg(null); setFree(e.target.value); }} />
        <Switch on={s.signups_open} onChange={(v) => set("signups_open", v)} label={t("admin.settings.signups")} />
      </section>

      {msg === "saved" && <Notice>{t("profile.saved")}</Notice>}
      {msg === "error" && <Notice>{t("auth.error.generic")}</Notice>}
      <Button onClick={save} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.settings.save")}</Button>
    </div>
  );
}
