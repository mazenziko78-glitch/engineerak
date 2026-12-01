"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Logo } from "./Logo";
import { ButtonLink } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { DashedCube } from "./ui/DashedCube";
import { Segments } from "./ui/Segments";

function ViewerPlaceholder() {
  const { t } = useI18n();
  return (
    <div className="flex h-[40vh] min-h-[240px] flex-col items-center justify-center gap-4 border-2 border-dashed border-muted bg-bg text-center">
      <DashedCube className="h-20 w-20" />
      <p className="text-muted">{t("auth.loading")}</p>
    </div>
  );
}
// The viewer loads after the page, so the first load stays small.
const HomeViewer = dynamic(() => import("./drawing/HomeViewer").then((m) => m.HomeViewer), { ssr: false, loading: () => <ViewerPlaceholder /> });

// Extra sections load after the page (and bring their own code), so the first load stays small.
const HomeSections = dynamic(() => import("./home/HomeSections"), { ssr: false });

/** "Free for a limited time" chip. Reads free_until from site_settings: shows the date, or hides once it has passed. */
function FreeChip() {
  const { t, locale } = useI18n();
  const [until, setUntil] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setUntil(null); return; }
    void sb.from("site_settings").select("free_until").eq("id", 1).maybeSingle()
      .then(({ data }) => setUntil((data as { free_until: string | null } | null)?.free_until ?? null), () => setUntil(null));
  }, []);
  if (until && new Date(until) < new Date()) return null;
  const text = until ? t("home.freeUntil", { date: new Date(until).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) }) : t("home.freeBanner");
  return <Chip variant="solid">{text}</Chip>;
}

const steps: { n: number; title: MessageKey; text: MessageKey }[] = [
  { n: 1, title: "home.how1.title", text: "home.how1.text" },
  { n: 2, title: "home.how2.title", text: "home.how2.text" },
  { n: 3, title: "home.how3.title", text: "home.how3.text" },
];

/** Home (5.2): hero, free banner, live mini viewer, how-it-works. */
export function HomeView() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-page px-4">
      <section className="flex flex-col items-center gap-6 py-12 text-center md:py-20">
        <FreeChip />
        <Logo size="lg" />
        <h1 className="max-w-2xl text-h2 md:text-h1">{t("site.tagline")}</h1>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href="/signup/">{t("home.startFree")}</ButtonLink>
          <ButtonLink href="/request/" variant="secondary">{t("home.requestDrawing")}</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="viewer-title" className="mb-12">
        <h2 id="viewer-title" className="mb-4 border-b-2 border-fg pb-2 text-h3">{t("home.viewerTitle")}</h2>
        <HomeViewer />
      </section>

      <section aria-labelledby="how-title">
        <h2 id="how-title" className="mb-4 border-b-2 border-fg pb-2 text-h3">{t("home.howTitle")}</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="flex flex-col gap-3 border-2 border-fg bg-bg p-5">
              <Chip className="self-start">{t("home.stepOf", { n: s.n, total: steps.length })}</Chip>
              <Segments total={steps.length} current={s.n} label={t("home.stepOf", { n: s.n, total: steps.length })} />
              <h3 className="text-h3">{t(s.title)}</h3>
              <p className="text-muted">{t(s.text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <HomeSections />
    </div>
  );
}
