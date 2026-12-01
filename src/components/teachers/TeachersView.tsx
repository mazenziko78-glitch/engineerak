"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { listTeachers } from "@/lib/lessons";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Field";

type Data = Awaited<ReturnType<typeof listTeachers>>;

/** Teachers page: profiles and their lessons. */
export function TeachersView() {
  const { t, locale } = useI18n();
  const { configured } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!configured) return;
    setStatus("loading");
    listTeachers().then((d) => { setData(d); setStatus("ok"); }).catch(() => setStatus("error"));
  }, [configured, tries]);

  const wrap = (c: ReactNode) => <div className="mx-auto max-w-page space-y-6 px-4 py-8"><h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("footer.teachers")}</h1>{c}</div>;
  if (!configured) return wrap(<Notice dashed>{t("auth.error.notConfigured")}</Notice>);
  if (status === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (status === "error" || !data) return wrap(<div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></div>);
  if (!data.teachers.length) return wrap(<Notice dashed>{t("teachers.empty")}</Notice>);

  return wrap(
    <ul className="grid gap-4 md:grid-cols-2">
      {data.teachers.map((tc) => {
        const mine = data.lessons.filter((l) => (l as { teacher_id?: string }).teacher_id === tc.id);
        const bio = locale === "ar" && tc.bio_ar ? tc.bio_ar : tc.bio_en;
        return (
          <li key={tc.id} className="space-y-3 border-2 border-fg bg-bg p-4">
            <div className="flex items-center gap-3">
              {tc.photo_url
                ? <img src={tc.photo_url} alt="" className="h-16 w-16 border-2 border-fg object-cover" />
                : <span aria-hidden="true" className="inline-flex h-16 w-16 items-center justify-center border-2 border-fg bg-orange text-h2 font-bold text-ink">{tc.name.charAt(0)}</span>}
              <div><h2 className="text-h3">{tc.name}</h2><p className="text-small text-muted">{[tc.university, tc.subject].filter(Boolean).join(" · ")}</p></div>
            </div>
            {bio && <p>{bio}</p>}
            {mine.length > 0 && (
              <div><h3 className="border-b border-line pb-1 font-semibold">{t("teachers.lessons")}</h3>
                <ul>{mine.map((l) => (
                  <li key={l.id}><Link href={`/lessons/view/?l=${l.id}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{locale === "ar" && l.title_ar ? l.title_ar : l.title_en}</Link></li>
                ))}</ul>
              </div>
            )}
          </li>
        );
      })}
    </ul>,
  );
}
