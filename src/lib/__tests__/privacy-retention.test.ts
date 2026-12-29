import { describe, expect, it } from "vitest";
import {
  SAMPLE_REQUEST_PII_RETENTION_DAYS,
  SHIPPING_ADDRESS_RETENTION_DAYS,
  VERIFICATION_DRAFT_RETENTION_DAYS,
  VERIFICATION_EVIDENCE_RETENTION_DAYS,
  addRetentionDays,
} from "@/lib/privacy-retention";

describe("privacy retention windows", () => {
  it("keeps verification artifacts for 30 days and shipping PII for a year", () => {
    expect(VERIFICATION_DRAFT_RETENTION_DAYS).toBe(30);
    expect(VERIFICATION_EVIDENCE_RETENTION_DAYS).toBe(30);
    expect(SAMPLE_REQUEST_PII_RETENTION_DAYS).toBe(180);
    expect(SHIPPING_ADDRESS_RETENTION_DAYS).toBe(365);
  });

  it("adds whole retention days without mutating the base date", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    const next = addRetentionDays(base, VERIFICATION_DRAFT_RETENTION_DAYS);

    expect(next.toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(base.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});
