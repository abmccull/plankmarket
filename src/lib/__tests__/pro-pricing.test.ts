import { describe, expect, it } from "vitest";
import { resolveBillingInterval } from "@/lib/pro-pricing";

describe("resolveBillingInterval", () => {
  it("accepts monthly and defaults every other value to annual", () => {
    expect(resolveBillingInterval("monthly")).toBe("monthly");
    expect(resolveBillingInterval("annual")).toBe("annual");
    expect(resolveBillingInterval(undefined)).toBe("annual");
    expect(resolveBillingInterval("weekly")).toBe("annual");
  });
});
