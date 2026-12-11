import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { and } from "drizzle-orm";

vi.mock("server-only", () => ({}));

process.env.SKIP_ENV_VALIDATION = "1";
process.env.NEXT_PUBLIC_APP_URL ??= "https://plankmarket.example";
process.env.EMAIL_FROM ??= "PlankMarket <noreply@plankmarket.example>";

const pgDialect = new PgDialect();

const { functions } = await import("@/lib/inngest/functions");
const { agentMonitor, buildAgentMonitorListingConditions } = await import(
  "@/lib/inngest/functions/agent-monitor"
);
const { expireStaleEntities } = await import(
  "@/lib/inngest/functions/listing-expiry-warning"
);
const { computeAgentRepriceDecision } = await import(
  "@/lib/inngest/functions/agent-repricer"
);
const {
  buildAutomaticMarkdownContinuationEventId,
  extractAutomaticMarkdownRunId,
} = await import("@/lib/inngest/functions/automatic-listing-markdown");
const { escapeCsvCell } = await import("@/server/routers/crm");
const { parseExtractedListingResponse } = await import(
  "@/lib/ai/listing-extractor"
);

describe("Workstream B background jobs, AI extractor & CRM hardening", () => {
  it("registers agentMonitor and expireStaleEntities in the Inngest function registry", () => {
    expect(functions).toContain(agentMonitor);
    expect(functions).toContain(expireStaleEntities);
  });

  it("builds agentMonitor SQL filters matching listingFilterSchema array and price fields", () => {
    const now = new Date("2026-08-01T12:00:00.000Z");
    const since = new Date("2026-08-01T08:00:00.000Z");
    const conditions = buildAgentMonitorListingConditions({
      filters: {
        materialType: ["hardwood", "engineered"],
        species: ["White Oak", "Hickory"],
        priceMin: 1.5,
        priceMax: 3.75,
        state: ["TX"],
        minLotSize: 500,
      },
      since,
      scanAt: now,
      viewer: {
        id: "11111111-1111-4111-8111-111111111111",
        role: "buyer",
        verificationStatus: "verified",
        businessState: "TX",
      },
    });

    const compiled = pgDialect.sqlToQuery(and(...conditions)!);
    expect(compiled.params).toContain("hardwood");
    expect(compiled.params).toContain("engineered");
    expect(compiled.params).toContain("White Oak");
    expect(compiled.params).toContain("Hickory");
    expect(compiled.params).toContain(1.5);
    expect(compiled.params).toContain(3.75);
    expect(compiled.params).toContain("TX");
    expect(compiled.params).toContain(500);
  });

  it("enforces explicit floorPrice, rounds to cents, syncs aligned buyNowPrice, and never raises prices in agentRepricer", () => {
    // Explicit floorPrice ($2.80) overrides lower percentFloor ($2.10 = 70% of $3.00)
    const clampedToExplicitFloor = computeAgentRepriceDecision({
      currentPrice: 2.95,
      originalPrice: 3.0,
      dropPercent: 10,
      floorPercent: 70,
      listingFloorPrice: 2.8,
      currentBuyNowPrice: 2.95,
    });
    expect(clampedToExplicitFloor).toEqual({
      shouldReprice: true,
      newPrice: 2.8,
      effectiveFloor: 2.8,
      nextBuyNowPrice: 2.8,
    });

    // Never raises price when currentPrice is already below effectiveFloor
    const neverRaise = computeAgentRepriceDecision({
      currentPrice: 2.5,
      originalPrice: 4.0,
      dropPercent: 5,
      floorPercent: 70, // $2.80 > $2.50!
      listingFloorPrice: 2.6,
      currentBuyNowPrice: 2.5,
    });
    expect(neverRaise.shouldReprice).toBe(false);
    expect(neverRaise.newPrice).toBe(2.5);

    // Preserves lower buyNowPrice rather than raising it
    const keepsLowerBuyNow = computeAgentRepriceDecision({
      currentPrice: 3.0,
      originalPrice: 3.0,
      dropPercent: 5,
      floorPercent: 70,
      listingFloorPrice: null,
      currentBuyNowPrice: 2.5,
    });
    expect(keepsLowerBuyNow).toEqual({
      shouldReprice: true,
      newPrice: 2.85,
      effectiveFloor: 2.1,
      nextBuyNowPrice: undefined,
    });
  });

  it("propagates runId in automaticListingMarkdown continuation event IDs across daily runs", () => {
    const day1 = buildAutomaticMarkdownContinuationEventId(
      "2026-08-01T05:00:00.000Z",
      "listing-100",
    );
    const day2 = buildAutomaticMarkdownContinuationEventId(
      "2026-08-02T05:00:00.000Z",
      "listing-100",
    );
    expect(day1).not.toBe(day2);
    expect(extractAutomaticMarkdownRunId(day1)).toBe("2026-08-01T05:00:00.000Z");
    expect(
      extractAutomaticMarkdownRunId("automatic-listing-markdown:2026-08-01T05:00:00.000Z"),
    ).toBe("2026-08-01T05:00:00.000Z");
  });

  it("neutralizes CSV formula injection payloads in escapeCsvCell", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("\"'=CMD|' /C calc'!A0\"");
    expect(escapeCsvCell("+1+1")).toBe("\"'+1+1\"");
    expect(escapeCsvCell("-2+3")).toBe("\"'-2+3\"");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("\"'@SUM(A1:A2)\"");
    expect(escapeCsvCell("\t=HYPERLINK()")).toBe("\"'\t=HYPERLINK()\"");
    expect(escapeCsvCell("Acme Flooring LLC")).toBe('"Acme Flooring LLC"');
  });

  it("strips markdown fences and validates extracted listing fields strictly with Zod", () => {
    const parsed = parseExtractedListingResponse(
      '```json\n{"fields":{"species":"White Oak","materialType":"hardwood","totalSqFt":1200},"confidence":{"species":"high","materialType":"high"}}\n```',
    );

    expect(parsed.fields).toEqual({
      species: "White Oak",
      materialType: "hardwood",
      totalSqFt: 1200,
    });
    expect(parsed.confidence).toEqual({
      species: "high",
      materialType: "high",
    });
    expect(() =>
      parseExtractedListingResponse(
        '{"fields":{"materialType":"hardwood","unexpectedKey":"boom"},"confidence":{}}',
      ),
    ).toThrow();
    expect(() => parseExtractedListingResponse("not json")).toThrow();
  });
});
