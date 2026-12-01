"use client";
import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { Notice } from "../ui/Field";

/**
 * Route guard. Hides pages from signed-out users (and non-admins when admin is set).
 * This is only the UX layer: the database (RLS) is what actually protects the data.
 */
export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const { ready, configured, user, profile } = useAuth();

  useEffect(() => {
    if (ready && configured && !user) {
      router.replace(`/signin/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [ready, configured, user, router]);

  const box = (text: string) => <div className="mx-auto max-w-md px-4 py-10"><Notice dashed>{text}</Notice></div>;
  if (!ready || (configured && !user)) return box(t("auth.loading"));
  if (!configured) return box(t("auth.error.notConfigured"));
  if (admin && profile?.role !== "admin") return box(t("guard.admin"));
  return <>{children}</>;
}
