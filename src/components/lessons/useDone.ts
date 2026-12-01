"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

/** Ids of the lessons the signed-in student has marked done (empty for guests). */
export function useDone(): Set<string> {
  const { user } = useAuth();
  const [done, setDone] = useState<Set<string>>(new Set());
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user) { setDone(new Set()); return; }
    void sb.from("progress").select("item_id").eq("item_type", "lesson").eq("status", "completed")
      .then(({ data }) => setDone(new Set((data ?? []).map((r: { item_id: string }) => r.item_id))));
  }, [user]);
  return done;
}
