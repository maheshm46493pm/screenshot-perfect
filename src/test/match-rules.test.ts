import { describe, expect, it } from "vitest";
import { allowedActions, canSeeContact, canSeeOtherImage } from "@/lib/match-rules";

describe("match privacy rules", () => {
  it("shares contact details only after ownership is confirmed", () => {
    expect(canSeeContact("pending")).toBe(false);
    expect(canSeeContact("claimed")).toBe(false);
    expect(canSeeContact("rejected")).toBe(false);
    expect(canSeeContact("confirmed")).toBe(true);
    expect(canSeeContact("recovered")).toBe(true);
  });

  it("hides photos that may show personal details until confirmed", () => {
    const idCard = { category: "ID Cards", has_sensitive_info: false };
    const flagged = { category: "Wallets", has_sensitive_info: true };
    const plain = { category: "Keys", has_sensitive_info: false };
    expect(canSeeOtherImage(idCard, "pending")).toBe(false);
    expect(canSeeOtherImage(flagged, "claimed")).toBe(false);
    expect(canSeeOtherImage(idCard, "confirmed")).toBe(true);
    expect(canSeeOtherImage(plain, "pending")).toBe(true);
  });

  it("lets only the owner claim and only the finder decide", () => {
    expect(allowedActions("owner", "pending").canClaim).toBe(true);
    expect(allowedActions("finder", "pending").canClaim).toBe(false);
    expect(allowedActions("finder", "claimed").canResolve).toBe(true);
    expect(allowedActions("owner", "claimed").canResolve).toBe(false);
    expect(allowedActions("owner", "confirmed").canMarkRecovered).toBe(true);
    expect(allowedActions("finder", "pending").canMarkRecovered).toBe(false);
  });
});
