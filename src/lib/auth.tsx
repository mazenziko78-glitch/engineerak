"use client";
import { createContext, useContext, useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import type { MessageKey } from "@/i18n/en";
import { getSupabase } from "./supabase";

export interface Profile {
  id: string;
  full_name: string;
  university: string | null;
  faculty: string | null;
  academic_year: string | null;
  phone: string | null;
  role: "student" | "teacher" | "admin";
  plan: "free" | "premium";
  plan_until: string | null;
  locale: "en" | "ar";
  avatar_url: string | null;
}
const COLUMNS = "id,full_name,university,faculty,academic_year,phone,role,plan,plan_until,locale,avatar_url";

interface AuthContext {
  /** false when the Supabase env vars are missing */
  configured: boolean;
  /** true once the session (and the profile, if signed in) has been checked */
  ready: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
}
const Ctx = createContext<AuthContext | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFor, setProfileFor] = useState<string | null>(null);
  const uid = session?.user.id ?? null;

  // 1) Session: restored from storage, or from the link in a confirmation / reset / Google email.
  useEffect(() => {
    if (!sb) { setSessionReady(true); return; }
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setSessionReady(true); });
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  // 2) Profile row for the signed-in user (separate effect: never call Supabase inside the auth callback).
  const load = useCallback(async () => {
    if (!sb || !uid) return;
    const { data } = await sb.from("profiles").select(COLUMNS).eq("id", uid).maybeSingle();
    setProfile((data as Profile | null) ?? null);
    setProfileFor(uid);
  }, [sb, uid]);

  useEffect(() => {
    if (!uid) { setProfile(null); setProfileFor(null); return; }
    void load();
  }, [uid, load]);

  const value = useMemo<AuthContext>(
    () => ({
      configured: !!sb,
      ready: sessionReady && (!uid || profileFor === uid),
      session,
      user: session?.user ?? null,
      profile,
      refreshProfile: load,
    }),
    [sb, sessionReady, uid, profileFor, session, profile, load],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthContext {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}

/** Turns a Supabase auth error message into one of our translated messages. */
export function authErrorKey(message: string): MessageKey {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "auth.error.invalid";
  if (m.includes("not confirmed")) return "auth.error.unconfirmed";
  if (m.includes("database error saving new user")) return "auth.error.signupClosed"; // raised by our sign-ups-closed trigger
  if (m.includes("rate limit") || m.includes("too many")) return "auth.error.rateLimit";
  return "auth.error.generic";
}
