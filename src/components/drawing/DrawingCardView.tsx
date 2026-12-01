"use client";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { diffKey, typeKey, type DrawingCard } from "@/lib/drawings";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { DrawingSvg } from "./DrawingSvg";

/** A drawing in a grid: thumbnail (final step), title, chips, and the student's progress mark. */
export function DrawingCardView({ card, status }: { card: DrawingCard; status?: string }) {
  const { t, locale } = useI18n();
  const title = locale === "ar" && card.title_ar ? card.title_ar : card.title_en;
  return (
    <Link href={`/drawings/view/?d=${encodeURIComponent(card.slug)}`} className="flex h-full flex-col border-2 border-fg bg-bg hover:border-orange">
      <div className="flex aspect-[4/3] items-center justify-center border-b-2 border-fg p-2">
        {card.drawing
          ? <DrawingSvg drawing={card.drawing} step={card.step_count} mode="final" weight={1.6} className="h-full w-full" label={title} />
          : <DashedCube className="h-16 w-16" />}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <h2 className="text-h3">{title}</h2>
        <div className="flex flex-wrap gap-2">
          <Chip>{typeKey[card.type] ? t(typeKey[card.type]) : card.type}</Chip>
          <Chip>{diffKey[card.difficulty] ? t(diffKey[card.difficulty]) : card.difficulty}</Chip>
        </div>
        <p className="mt-auto flex flex-wrap items-center justify-between gap-2 text-small text-muted">
          <span>{t("lib.steps", { n: card.step_count })}{card.sheet_code ? ` · ${card.sheet_code}` : ""}</span>
          {status === "completed" && <Chip variant="solid">{t("lib.completed")}</Chip>}
          {status === "in_progress" && <Chip>{t("lib.inProgress")}</Chip>}
        </p>
      </div>
    </Link>
  );
}

