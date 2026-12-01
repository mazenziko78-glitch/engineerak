"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { getHomeData } from "@/lib/lessons";
import { DrawingCardView } from "../drawing/DrawingCardView";
import { Chip } from "../ui/Chip";

type Data = Awaited<ReturnType<typeof getHomeData>>;

/** Home extras: featured drawings, featured sheets, latest lessons, partners strip. Empty lists hide their section. */
export default function HomeSections() {
  const { t, locale } = useI18n();
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => { getHomeData().then(setD).catch(() => setD(null)); }, []);
  if (!d) return null; // quiet failure: the page is complete without these sections

  const pick = (en: string, ar: string | null) => (locale === "ar" && ar ? ar : en);
  const head = (title: string, href: string) => (
    <div className="mb-4 flex items-end justify-between gap-3 border-b-2 border-fg pb-2">
      <h2 className="text-h3">{title}</h2>
      <Link href={href} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("home.seeAll")}</Link>
    </div>
  );
  return (
    <>
      {d.drawings.length > 0 && (
        <section className="mt-12">
          {head(t("home.featuredDrawings"), "/drawings/")}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.drawings.map((c) => <li key={c.id}><DrawingCardView card={c} /></li>)}</ul>
        </section>
      )}
      {d.sheets.length > 0 && (
        <section className="mt-12">
          {head(t("home.featuredSheets"), "/sheets/")}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {d.sheets.map((s) => (
              <li key={s.id}>
                <Link href={`/sheets/view/?s=${s.id}`} className="flex h-full flex-col gap-2 border-2 border-fg bg-bg p-4 hover:border-orange">
                  <span className="text-h3 font-bold">{pick(s.title_en, s.title_ar)}</span>
                  {s.sheet_number != null && <Chip variant="solid" className="self-start">#{s.sheet_number}</Chip>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.lessons.length > 0 && (
        <section className="mt-12">
          {head(t("home.latestLessons"), "/lessons/")}
          <ul className="border-2 border-fg bg-bg">
            {d.lessons.map((l) => (
              <li key={l.id} className="border-b border-line last:border-b-0">
                <Link href={`/lessons/view/?l=${l.id}`} className="flex min-h-11 items-center border-s-4 border-transparent px-4 py-2 hover:border-orange hover:bg-faint">{pick(l.title_en, l.title_ar)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.partners.length > 0 && (
        <section className="mt-12" aria-label={t("home.partners")}>
          <h2 className="mb-4 border-b-2 border-fg pb-2 text-h3">{t("home.partners")}</h2>
          <ul className="flex flex-wrap items-center gap-4">
            {d.partners.map((p) => (
              <li key={p.id}>
                {(() => {
                  const inner = p.logo_url ? <img src={p.logo_url} alt={p.name} className="h-12 w-auto max-w-40 object-contain" /> : <span className="font-semibold">{p.name}</span>;
                  const ok = p.url && /^https?:\/\//.test(p.url);
                  return ok
                    ? <a href={p.url!} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center border-2 border-fg bg-bg px-3 hover:border-orange">{inner}</a>
                    : <span className="flex min-h-11 items-center border-2 border-fg bg-bg px-3">{inner}</span>;
                })()}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
