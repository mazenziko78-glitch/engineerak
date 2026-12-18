"use client";
import { useI18n } from "@/i18n";
import { explainStep, explainWrong, openTutor, type TutorContext } from "@/lib/tutor";
import { buttonClasses } from "../ui/Button";

/** "Why is this wrong?" : shown with the sheet's own explanation after a wrong answer. */
export function WhyWrongButton({ context }: { context: TutorContext }) {
  const { t, locale } = useI18n();
  return <button type="button" className={buttonClasses("secondary")} onClick={() => explainWrong({ lang: locale, context })}>{t("tutor.why")}</button>;
}

/** "Explain this step" : sits under the step text in the drawing viewer. */
export function ExplainStepButton({ context }: { context: TutorContext }) {
  const { t, locale } = useI18n();
  return <button type="button" className={buttonClasses("secondary")} onClick={() => explainStep({ lang: locale, context })}>{t("tutor.explainStep")}</button>;
}

export function AskTutorButton({ context }: { context?: TutorContext }) {
  const { t, locale } = useI18n();
  return <button type="button" className={buttonClasses("secondary")} onClick={() => openTutor({ lang: locale, context })}>{t("tutor.ask")}</button>;
}
