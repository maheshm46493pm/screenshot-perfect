// Rules that decide what each side of a match may see and do. Kept pure so they can be tested.

export type MatchStatus = "pending" | "claimed" | "confirmed" | "rejected" | "recovered";
export type ViewerSide = "owner" | "finder";

/** Minimum AI score (0-100) for a pair to be saved as a potential match. */
export const MATCH_THRESHOLD = 55;

const VERIFIED: readonly MatchStatus[] = ["confirmed", "recovered"];

export function isVerified(status: MatchStatus): boolean {
  return VERIFIED.includes(status);
}

/** Contact details are shared only after the finder has confirmed ownership. */
export function canSeeContact(status: MatchStatus): boolean {
  return isVerified(status);
}

/**
 * The other person's photo stays hidden while it may show personal details
 * (ID cards, or anything the AI flagged) until ownership is confirmed.
 */
export function canSeeOtherImage(
  item: { category: string; has_sensitive_info: boolean },
  status: MatchStatus,
): boolean {
  const sensitive = item.has_sensitive_info || item.category === "ID Cards";
  return !sensitive || isVerified(status);
}

export function allowedActions(side: ViewerSide, status: MatchStatus) {
  return {
    canClaim: side === "owner" && status === "pending",
    canResolve: side === "finder" && status === "claimed",
    canMarkRecovered: status === "confirmed",
  };
}
