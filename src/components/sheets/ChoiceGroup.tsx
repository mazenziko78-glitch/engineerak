"use client";
import { useId } from "react";
import { useI18n } from "@/i18n";
import { Chip } from "../ui/Chip";

export type ChoiceValue = string | boolean;
export interface ChoiceItem { key: string; value: ChoiceValue; label: string; image?: string }
export type ChoiceMark = "selected" | "correct" | "wrong" | null;

/**
 * Radio-style answers (multiple choice and true/false). Native radios, so keyboard and screen readers just work.
 * State is shown with border style AND a text label, never colour alone:
 * selected = thick orange, correct = thick green + "Correct answer", chosen-but-wrong = thick dashed orange + "Not quite".
 */
export function ChoiceGroup({ legend, items, selected, onSelect, disabled, mark }: {
  legend: string; items: ChoiceItem[]; selected: ChoiceValue | null; onSelect: (v: ChoiceValue) => void;
  disabled: boolean; mark: (item: ChoiceItem) => ChoiceMark;
}) {
  const { t } = useI18n();
  const name = useId();
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="sr-only">{legend}</legend>
      {items.map((it) => {
        const m = mark(it);
        const border = m === "correct" ? "border-4 border-ok" : m === "wrong" ? "border-4 border-dashed border-orange" : m === "selected" ? "border-4 border-orange" : "border-2 border-fg";
        return (
          <label key={it.key} className={`flex min-h-11 cursor-pointer items-center gap-3 bg-bg p-3 ${border}`}>
            <input type="radio" name={name} className="h-5 w-5 shrink-0 accent-orange" checked={selected === it.value} onChange={() => onSelect(it.value)} />
            <span className="flex flex-1 flex-col gap-2">
              {it.image && <img src={it.image} alt="" className="max-h-40 w-auto max-w-full object-contain" />}
              <span>{it.label}</span>
            </span>
            {m === "correct" && <Chip variant="solid">{t("sheet.rightAnswer")}</Chip>}
            {m === "wrong" && <Chip>{t("sheet.notQuite")}</Chip>}
          </label>
        );
      })}
    </fieldset>
  );
}
