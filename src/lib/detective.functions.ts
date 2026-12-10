import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  analyzeItem,
  claimMatch,
  findMatches,
  friendlyAiError,
  listMatchesFor,
  recoverMatch,
  resolveMatch,
} from "./detective.server";

const itemInput = z.object({ itemId: z.string().uuid() });
const matchInput = z.object({ matchId: z.string().uuid() });

type StepResult = { ok: true; matches: number } | { ok: false; error: string };

/** Step 1 of the investigation: the vision agent studies the caller's own report. */
export const analyzeReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => itemInput.parse(d))
  .handler(async ({ data, context }): Promise<StepResult> => {
    const { data: item } = await context.supabase
      .from("items")
      .select("*")
      .eq("id", data.itemId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!item) return { ok: false, error: "Report not found." };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await analyzeItem(supabaseAdmin, item);
      return { ok: true, matches: 0 };
    } catch (error) {
      return { ok: false, error: friendlyAiError(error) };
    }
  });

/** Step 2: the matching agent compares the caller's report with everyone else's open reports. */
export const matchReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => itemInput.parse(d))
  .handler(async ({ data, context }): Promise<StepResult> => {
    const { data: item } = await context.supabase
      .from("items")
      .select("id")
      .eq("id", data.itemId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!item) return { ok: false, error: "Report not found." };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const matches = await findMatches(supabaseAdmin, item.id);
      return { ok: true, matches };
    } catch (error) {
      return { ok: false, error: friendlyAiError(error) };
    }
  });

export const getMyMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return listMatchesFor(supabaseAdmin, context.userId);
  });

export const submitClaim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    matchInput.extend({ proof: z.string().trim().min(10).max(1000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await claimMatch(supabaseAdmin, context.userId, data.matchId, data.proof);
    return { ok: true };
  });

export const reviewClaim = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => matchInput.extend({ approve: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await resolveMatch(supabaseAdmin, context.userId, data.matchId, data.approve);
    return { ok: true };
  });

export const markRecovered = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => matchInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await recoverMatch(supabaseAdmin, context.userId, data.matchId);
    return { ok: true };
  });
