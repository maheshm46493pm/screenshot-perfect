import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import type { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import { IMAGE_BUCKET } from "./constants";
import {
  MATCH_THRESHOLD,
  allowedActions,
  canSeeContact,
  canSeeOtherImage,
  type MatchStatus,
  type ViewerSide,
} from "./match-rules";

type Admin = typeof supabaseAdmin;
type ItemRow = Database["public"]["Tables"]["items"]["Row"];
type MatchRow = Database["public"]["Tables"]["matches"]["Row"];

type UserContent =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail: "auto" };

async function askJson(
  name: string,
  schema: Record<string, unknown>,
  instructions: string,
  content: UserContent[],
): Promise<unknown> {
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions,
    input: [{ role: "user", content }],
    reasoning: { effort: "low" },
    text: { format: { type: "json_schema", name, schema, strict: true } },
  });
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
  }
  return JSON.parse(text);
}

export function friendlyAiError(error: unknown): string {
  if (error instanceof GatewayError) {
    console.error("[detective] gateway error", error.code, error.httpStatus, error.ids);
    if (error.httpStatus === 402) return "AI credits have run out, so the detective is paused.";
    if (error.httpStatus === 429) return "The detective is busy right now. Try again in a minute.";
    return "The AI detective could not finish this step. Try again from My Reports.";
  }
  console.error("[detective] error", error);
  return "Something went wrong while investigating. Try again from My Reports.";
}

const profileSchema = z.object({
  summary: z.string(),
  item_type: z.string(),
  colors: z.array(z.string()),
  brand: z.string(),
  distinguishing_marks: z.array(z.string()),
  keywords: z.array(z.string()),
  contains_sensitive_info: z.boolean(),
});

const profileJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "item_type",
    "colors",
    "brand",
    "distinguishing_marks",
    "keywords",
    "contains_sensitive_info",
  ],
  properties: {
    summary: { type: "string" },
    item_type: { type: "string" },
    colors: { type: "array", items: { type: "string" } },
    brand: { type: "string" },
    distinguishing_marks: { type: "array", items: { type: "string" } },
    keywords: { type: "array", items: { type: "string" } },
    contains_sensitive_info: { type: "boolean" },
  },
};

function describeItem(item: ItemRow): string {
  return [
    `Report type: ${item.kind}`,
    `Name: ${item.name || "unknown"}`,
    `Category: ${item.category}`,
    `Description: ${item.description || "none"}`,
    `Extra details: ${item.features || "none"}`,
    `Location: ${item.location || "unknown"}`,
    `Date and time: ${item.occurred_at}`,
  ].join("\n");
}

/** Vision step: looks at the photo and text and stores a privacy-safe profile of the item. */
export async function analyzeItem(admin: Admin, item: ItemRow): Promise<void> {
  const content: UserContent[] = [{ type: "input_text", text: describeItem(item) }];
  if (item.image_path) {
    const { data: file, error } = await admin.storage.from(IMAGE_BUCKET).download(item.image_path);
    if (error) throw new Error(`Could not read the item photo: ${error.message}`);
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    content.push({
      type: "input_image",
      image_url: `data:${file.type || "image/jpeg"};base64,${base64}`,
      detail: "auto",
    });
  }
  const raw = await askJson(
    "item_profile",
    profileJsonSchema,
    "You are the vision agent of a campus lost-and-found service. Describe the item from the report text and photo so it can be matched with other reports. " +
      "Never copy personal details into any field: no names, ID or card numbers, phone numbers, emails or addresses read from the item. " +
      "Set contains_sensitive_info to true when the photo or text shows such details (ID cards, bank cards, documents, screens with personal data). " +
      "summary is one or two neutral sentences. brand is an empty string when unknown.",
    content,
  );
  const profile = profileSchema.parse(raw);
  const { error: updateError } = await admin
    .from("items")
    .update({ ai_profile: profile as Json, has_sensitive_info: profile.contains_sensitive_info })
    .eq("id", item.id);
  if (updateError) throw new Error(updateError.message);
}

const scoringSchema = z.object({
  matches: z.array(
    z.object({
      candidate_id: z.string(),
      score: z.number(),
      reasons: z.array(z.string()),
    }),
  ),
});

const scoringJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["matches"],
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["candidate_id", "score", "reasons"],
        properties: {
          candidate_id: { type: "string" },
          score: { type: "number" },
          reasons: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

function candidateBrief(item: ItemRow) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    description: item.description,
    details: item.features,
    location: item.location,
    date_time: item.occurred_at,
    ai_profile: item.ai_profile,
  };
}

/** Matching step: compares one report with open reports of the opposite kind. Returns new matches created. */
export async function findMatches(admin: Admin, itemId: string): Promise<number> {
  const { data: item, error } = await admin.from("items").select("*").eq("id", itemId).single();
  if (error) throw new Error(error.message);
  if (item.status === "recovered") return 0;

  const otherKind = item.kind === "lost" ? "found" : "lost";
  const { data: candidates, error: candidatesError } = await admin
    .from("items")
    .select("*")
    .eq("kind", otherKind)
    .neq("status", "recovered")
    .neq("user_id", item.user_id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (candidatesError) throw new Error(candidatesError.message);
  if (candidates.length === 0) return 0;

  const raw = await askJson(
    "match_scores",
    scoringJsonSchema,
    "You are the matching agent of a campus lost-and-found service. Compare the target report with each candidate report of the opposite kind. " +
      "Score 0-100 how likely they are the same physical item, weighing item type, colour, brand, distinguishing marks, category, how close the locations are and whether the found time is plausible after the lost time. " +
      "Return only candidates scoring 40 or more, using their exact id. " +
      "reasons are 2-4 short, general statements (for example 'Same colour and brand', 'Found close to where it was lost'). " +
      "Never quote identifying marks, serial or ID numbers, names or contact details in reasons.",
    [
      {
        type: "input_text",
        text: JSON.stringify({
          target: candidateBrief(item),
          candidates: candidates.map(candidateBrief),
        }),
      },
    ],
  );
  const scored = scoringSchema.parse(raw);
  const byId = new Map(candidates.map((c) => [c.id, c]));

  let created = 0;
  for (const result of scored.matches) {
    const candidate = byId.get(result.candidate_id);
    const score = Math.round(Math.min(100, Math.max(0, result.score)));
    if (!candidate || score < MATCH_THRESHOLD) continue;
    const lost = item.kind === "lost" ? item : candidate;
    const found = item.kind === "found" ? item : candidate;

    const { data: inserted, error: insertError } = await admin
      .from("matches")
      .upsert(
        {
          lost_item_id: lost.id,
          found_item_id: found.id,
          lost_user_id: lost.user_id,
          found_user_id: found.user_id,
          score,
          reasons: result.reasons.slice(0, 4) as Json,
        },
        { onConflict: "lost_item_id,found_item_id", ignoreDuplicates: true },
      )
      .select("id");
    if (insertError) throw new Error(insertError.message);
    const match = inserted[0];
    if (!match) continue;
    created += 1;

    await notify(admin, [
      {
        user_id: lost.user_id,
        match_id: match.id,
        title: "Possible match for your lost item",
        body: `The detective found a ${score}% match for "${lost.name || lost.category}".`,
      },
      {
        user_id: found.user_id,
        match_id: match.id,
        title: "Someone may be looking for an item you found",
        body: `A lost report matches your found ${found.name || found.category} (${score}%).`,
      },
    ]);
  }
  return created;
}

type NewNotification = Database["public"]["Tables"]["notifications"]["Insert"];

async function notify(admin: Admin, rows: NewNotification[]): Promise<void> {
  const { error } = await admin.from("notifications").insert(rows);
  if (error) console.error("[detective] notification failed", error.message);
}

export type MatchItemView = {
  id: string;
  name: string;
  category: string;
  description: string;
  location: string;
  occurredAt: string;
  holdingStatus: string | null;
  summary: string | null;
  imageUrl: string | null;
  imageHidden: boolean;
  contact: string | null;
  reporterName: string | null;
};

export type MatchView = {
  id: string;
  score: number;
  reasons: string[];
  status: MatchStatus;
  side: ViewerSide;
  claimNote: string | null;
  createdAt: string;
  lost: MatchItemView;
  found: MatchItemView;
  canClaim: boolean;
  canResolve: boolean;
  canMarkRecovered: boolean;
};

function summaryOf(profile: Json | null): string | null {
  if (profile && typeof profile === "object" && !Array.isArray(profile)) {
    const summary = profile["summary"];
    if (typeof summary === "string") return summary;
  }
  return null;
}

export async function listMatchesFor(admin: Admin, userId: string): Promise<MatchView[]> {
  const { data: matches, error } = await admin
    .from("matches")
    .select("*")
    .or(`lost_user_id.eq.${userId},found_user_id.eq.${userId}`)
    .order("score", { ascending: false });
  if (error) throw new Error(error.message);
  if (matches.length === 0) return [];

  const itemIds = [...new Set(matches.flatMap((m) => [m.lost_item_id, m.found_item_id]))];
  const { data: items, error: itemsError } = await admin.from("items").select("*").in("id", itemIds);
  if (itemsError) throw new Error(itemsError.message);
  const itemsById = new Map(items.map((i) => [i.id, i]));

  const userIds = [...new Set(matches.flatMap((m) => [m.lost_user_id, m.found_user_id]))];
  const { data: profiles } = await admin.from("profiles").select("id, full_name").in("id", userIds);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const paths = items.flatMap((i) => (i.image_path ? [i.image_path] : []));
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(IMAGE_BUCKET).createSignedUrls(paths, 3600);
    for (const entry of signed ?? []) {
      if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
    }
  }

  const views: MatchView[] = [];
  for (const match of matches) {
    const lost = itemsById.get(match.lost_item_id);
    const found = itemsById.get(match.found_item_id);
    if (!lost || !found) continue;
    const status = match.status as MatchStatus;
    const side: ViewerSide = match.lost_user_id === userId ? "owner" : "finder";

    const toView = (item: ItemRow): MatchItemView => {
      const mine = item.user_id === userId;
      const showImage = mine || canSeeOtherImage(item, status);
      const showPrivate = mine || canSeeContact(status);
      return {
        id: item.id,
        name: item.name,
        category: item.category,
        description: mine ? item.description : (summaryOf(item.ai_profile) ?? ""),
        location: item.location,
        occurredAt: item.occurred_at,
        holdingStatus: item.holding_status,
        summary: summaryOf(item.ai_profile),
        imageUrl: showImage && item.image_path ? (urls.get(item.image_path) ?? null) : null,
        imageHidden: Boolean(item.image_path) && !showImage,
        contact: showPrivate ? item.contact_info || null : null,
        reporterName: showPrivate ? (names.get(item.user_id) ?? null) : null,
      };
    };

    views.push({
      id: match.id,
      score: match.score,
      reasons: Array.isArray(match.reasons)
        ? match.reasons.filter((r): r is string => typeof r === "string")
        : [],
      status,
      side,
      claimNote: match.claim_note,
      createdAt: match.created_at,
      lost: toView(lost),
      found: toView(found),
      ...allowedActions(side, status),
    });
  }
  return views;
}

async function loadMatch(admin: Admin, matchId: string, userId: string) {
  const { data: match, error } = await admin.from("matches").select("*").eq("id", matchId).single();
  if (error) throw new Error("Match not found");
  if (match.lost_user_id !== userId && match.found_user_id !== userId) {
    throw new Error("Match not found");
  }
  const side: ViewerSide = match.lost_user_id === userId ? "owner" : "finder";
  return { match, side, actions: allowedActions(side, match.status as MatchStatus) };
}

async function setStatus(admin: Admin, match: MatchRow, patch: Partial<MatchRow>) {
  const { error } = await admin
    .from("matches")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", match.id);
  if (error) throw new Error(error.message);
}

export async function claimMatch(admin: Admin, userId: string, matchId: string, proof: string) {
  const { match, actions } = await loadMatch(admin, matchId, userId);
  if (!actions.canClaim) throw new Error("This match cannot be claimed right now.");
  await setStatus(admin, match, { status: "claimed", claim_note: proof });
  await notify(admin, [
    {
      user_id: match.found_user_id,
      match_id: match.id,
      title: "Ownership claim to review",
      body: "Someone says the item you found is theirs. Check their proof and confirm or decline.",
    },
  ]);
}

export async function resolveMatch(admin: Admin, userId: string, matchId: string, approve: boolean) {
  const { match, actions } = await loadMatch(admin, matchId, userId);
  if (!actions.canResolve) throw new Error("This claim cannot be reviewed right now.");
  await setStatus(admin, match, { status: approve ? "confirmed" : "rejected" });
  if (approve) {
    await admin
      .from("items")
      .update({ status: "matched" })
      .in("id", [match.lost_item_id, match.found_item_id])
      .eq("status", "open");
  }
  await notify(admin, [
    {
      user_id: match.lost_user_id,
      match_id: match.id,
      title: approve ? "Ownership confirmed" : "Claim declined",
      body: approve
        ? "The finder confirmed the item is yours. Contact details are now shared so you can arrange pickup."
        : "The finder did not recognise your proof for this item.",
    },
  ]);
}

export async function recoverMatch(admin: Admin, userId: string, matchId: string) {
  const { match, side, actions } = await loadMatch(admin, matchId, userId);
  if (!actions.canMarkRecovered) throw new Error("Ownership must be confirmed first.");
  await setStatus(admin, match, { status: "recovered" });
  await admin
    .from("items")
    .update({ status: "recovered" })
    .in("id", [match.lost_item_id, match.found_item_id]);
  await notify(admin, [
    {
      user_id: side === "owner" ? match.found_user_id : match.lost_user_id,
      match_id: match.id,
      title: "Item returned",
      body: "This item was marked as returned to its owner. Case closed.",
    },
  ]);
}
