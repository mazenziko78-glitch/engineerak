"use client";
import { useState } from "react";
import { useI18n } from "@/i18n";

/** Click-to-load YouTube (privacy-enhanced domain). Nothing from YouTube loads until the student presses play. */
export function LazyYouTube({ id, title }: { id: string; title: string }) {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  return (
    <div className="aspect-video w-full border-2 border-fg bg-bg">
      {on ? (
        <iframe className="h-full w-full" title={title} loading="lazy" allowFullScreen
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" onClick={() => setOn(true)} className="flex h-full w-full flex-col items-center justify-center gap-3 border-2 border-dashed border-muted hover:border-orange">
          <span aria-hidden="true" className="inline-flex h-14 w-14 items-center justify-center border-4 border-orange text-h2 font-bold">▶</span>
          <span className="font-semibold">{t("les.playVideo")}</span>
          <span className="max-w-xs text-small text-muted">{title}</span>
        </button>
      )}
    </div>
  );
}
