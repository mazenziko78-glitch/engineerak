"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { ButtonLink } from "../ui/Button";

/** Signed out: Sign in button (desktop). Signed in: initials button that opens Profile / Sign out. */
export function AccountMenu() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  if (!user) return <ButtonLink href="/signin/" className="hidden md:inline-flex">{t("auth.signin")}</ButtonLink>;

  const initial = (profile?.full_name || user.email || "?").trim().charAt(0).toUpperCase();
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label={t("account.menu")} onClick={() => setOpen((o) => !o)}
        className="inline-flex h-11 w-11 items-center justify-center border-2 border-fg bg-orange font-bold text-ink">
        {initial}
      </button>
      {open && (
        <div className="absolute end-0 top-full z-30 mt-2 w-52 border-2 border-fg bg-bg">
          <Link href="/dashboard/" onClick={() => setOpen(false)} className="flex min-h-11 items-center px-4 font-semibold hover:bg-fg hover:text-bg">{t("dash.title")}</Link>
          <Link href="/profile/" onClick={() => setOpen(false)} className="flex min-h-11 items-center border-t-2 border-fg px-4 font-semibold hover:bg-fg hover:text-bg">{t("nav.profile")}</Link>
          <Link href="/request/mine/" onClick={() => setOpen(false)} className="flex min-h-11 items-center border-t-2 border-fg px-4 font-semibold hover:bg-fg hover:text-bg">{t("req.mine")}</Link>
          <button type="button" className="flex min-h-11 w-full items-center border-t-2 border-fg px-4 text-start font-semibold hover:bg-fg hover:text-bg"
            onClick={async () => { await getSupabase()?.auth.signOut(); setOpen(false); router.replace("/"); }}>
            {t("profile.signout")}
          </button>
        </div>
      )}
    </div>
  );
}
