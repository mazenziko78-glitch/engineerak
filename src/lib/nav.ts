import type { MessageKey } from "@/i18n/en";
import type { IconName } from "@/components/ui/Icon";

export interface NavItem { href: string; labelKey: MessageKey; icon: IconName }

/** Top navigation (desktop). */
export const mainNav: NavItem[] = [
  { href: "/drawings/", labelKey: "nav.drawings", icon: "drawings" },
  { href: "/sheets/", labelKey: "nav.sheets", icon: "sheets" },
  { href: "/lessons/", labelKey: "nav.lessons", icon: "lessons" },
  { href: "/request/", labelKey: "nav.request", icon: "drawings" },
];

/** Bottom tab bar (mobile): Home, Drawings, Sheets, Lessons, Profile. */
export const tabNav: NavItem[] = [
  { href: "/", labelKey: "nav.home", icon: "home" },
  { href: "/drawings/", labelKey: "nav.drawings", icon: "drawings" },
  { href: "/sheets/", labelKey: "nav.sheets", icon: "sheets" },
  { href: "/lessons/", labelKey: "nav.lessons", icon: "lessons" },
  { href: "/profile/", labelKey: "nav.profile", icon: "user" },
];

/** Social URLs. [PLACEHOLDER]: add the real links; empty means "show the handle without a link". */
/** [PLACEHOLDER] contactEmail: add the real address; empty shows a placeholder on the Contact page. */
export const social = { contactEmail: "", handle: "@engineerak", instagram: "", facebook: "", tiktok: "" };
