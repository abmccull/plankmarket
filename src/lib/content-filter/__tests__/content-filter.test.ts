import { describe, expect, it } from "vitest";
import { analyzeContent } from "../index";

describe("content filter hardening", () => {
  it("normalizes NFKC fullwidth digits and strips zero-width characters to block obfuscated phone numbers", () => {
    const fullwidth = analyzeContent("Call me at ５５５-１２３-４５６７ today");
    expect(fullwidth.allowed).toBe(false);
    expect(fullwidth.highConfidenceDetections.length).toBeGreaterThan(0);

    const zeroWidth = analyzeContent("Reach out at 5\u200B55-123-4567 anytime");
    expect(zeroWidth.allowed).toBe(false);
    expect(zeroWidth.highConfidenceDetections.length).toBeGreaterThan(0);
  });

  it("blocks toll-free phone numbers across all toll-free prefixes", () => {
    for (const phone of ["800-555-1234", "888-555-1234", "877-555-1234", "833-555-1234"]) {
      const result = analyzeContent(`Direct line is ${phone}`);
      expect(result.allowed, `expected ${phone} to be blocked`).toBe(false);
      expect(result.highConfidenceDetections.length).toBeGreaterThan(0);
    }
  });

  it("prevents phone smuggling immediately after whitelisted prefixes like SKU:, PM-, or sqft", () => {
    for (const payload of [
      "SKU: 555-123-4567",
      "PM-5551234567",
      "555-123-4567 sqft available",
    ]) {
      const result = analyzeContent(payload);
      expect(result.allowed, `expected "${payload}" to be blocked`).toBe(false);
      expect(result.highConfidenceDetections.length).toBeGreaterThan(0);
    }
  });

  it("does not falsely flag legitimate flooring unit abbreviations like sq.ft", () => {
    const result = analyzeContent(
      "We have 5,000 sq.ft of 0.5 in. white oak (12 mm, 20 mil wear layer) on 12 pallets.",
    );
    expect(result.allowed).toBe(true);
    expect(result.detections).toHaveLength(0);
  });
});
