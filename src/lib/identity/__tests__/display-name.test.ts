import { describe, expect, it } from "vitest";
import {
  getAnonymousDisplayName,
  getAnonymousInitials,
  getRoleLabel,
  shouldRevealIdentity,
} from "@/lib/identity/display-name";

describe("identity masking", () => {
  it("never reveals admin identity as a marketplace party", () => {
    expect(
      getAnonymousDisplayName({
        id: "admin-1",
        role: "admin",
        name: "Alec Admin",
        businessState: "CO",
      }),
    ).toBe("PlankMarket Support");
    expect(getAnonymousInitials("admin")).toBe("PS");
  });

  it("builds a stable anonymous seller label without names or locations", () => {
    const first = getAnonymousDisplayName({
      id: "seller-123",
      role: "seller",
      name: "Hidden Mill",
      businessCity: "Portland",
      businessState: "OR",
    });
    const second = getAnonymousDisplayName({
      id: "seller-123",
      role: "seller",
      name: "Different Name",
      businessState: "WA",
    });

    expect(first).toBe(second);
    expect(first).toMatch(/^Verified (Seller|Supplier) PM-[A-Z0-9]{5}$/);
    expect(first).not.toContain("Hidden");
    expect(first).not.toContain("Portland");
    expect(first).not.toContain("OR");
  });

  it("keeps distinct parties distinguishable by opaque code", () => {
    const sellerA = getAnonymousDisplayName({ id: "seller-a", role: "seller" });
    const sellerB = getAnonymousDisplayName({ id: "seller-b", role: "seller" });
    expect(sellerA).not.toBe(sellerB);
  });

  it("reveals identity only after delivery or completion", () => {
    expect(shouldRevealIdentity("pending")).toBe(false);
    expect(shouldRevealIdentity("confirmed")).toBe(false);
    expect(shouldRevealIdentity("processing")).toBe(false);
    expect(shouldRevealIdentity("shipped")).toBe(false);
    expect(shouldRevealIdentity("cancelled")).toBe(false);
    expect(shouldRevealIdentity("refunded")).toBe(false);
    expect(shouldRevealIdentity("delivered")).toBe(true);
    expect(shouldRevealIdentity("completed")).toBe(true);
  });

  it("varies buyer and seller role labels deterministically", () => {
    expect(["Seller", "Supplier"]).toContain(getRoleLabel("seller", "user-1"));
    expect(getRoleLabel("seller", "user-1")).toBe(getRoleLabel("seller", "user-1"));
    expect(["Buyer", "Professional"]).toContain(getRoleLabel("buyer", "user-2"));
    expect(getRoleLabel("admin")).toBe("Admin");
    expect(getAnonymousInitials("seller")).toBe("VS");
    expect(getAnonymousInitials("buyer")).toBe("VB");
  });
});
