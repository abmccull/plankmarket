import { describe, expect, it } from "vitest";
import {
  computeListingQuality,
  generateListingTitle,
} from "@/lib/listing-quality";

const completeHardwood = {
  materialType: "hardwood" as const,
  condition: "new_overstock" as const,
  brand: "Example Mill",
  species: "White Oak",
  finish: "matte" as const,
  grade: "select" as const,
  color: "Natural",
  thickness: 0.75,
  width: 5,
  locationZip: "80202",
  locationState: "CO",
  description: "Kiln-dried white oak closeout with consistent milling and grade.",
  modelNumber: "WO-5",
  sqFtPerBox: 20,
  boxesPerPallet: 40,
  totalPallets: 2,
  totalSqFt: 1600,
  palletWeight: 1800,
  palletLength: 48,
  palletWidth: 40,
  palletHeight: 48,
  certifications: ["FSC"],
  reasonCode: "warehouse_clearance" as const,
  photoCount: 8,
};

describe("computeListingQuality", () => {
  it("flags required gaps on an empty listing and stays ship-unready", () => {
    const result = computeListingQuality({});

    expect(result.score).toBe(0);
    expect(result.shipReady).toBe(false);
    expect(result.requiredMissing).toEqual(
      expect.arrayContaining([
        "Location ZIP",
        "Location State",
        "Brand",
        "Color",
        "At least 3 photos (have 0)",
      ]),
    );
    expect(result.missingByCategory.photos).toContain("Minimum 3 photos");
  });

  it("scores a complete hardwood lot as ship-ready", () => {
    const result = computeListingQuality(completeHardwood);

    expect(result.requiredMissing).toEqual([]);
    expect(result.shipReady).toBe(true);
    expect(result.score).toBe(79);
  });

  it("requires vinyl wear layer, thickness, and width", () => {
    const result = computeListingQuality({
      materialType: "vinyl_lvp" as const,
      brand: "Example",
      colorFamily: "gray",
      locationZip: "80202",
      locationState: "CO",
      photoCount: 3,
    });

    expect(result.requiredMissing).toEqual(
      expect.arrayContaining(["Wear Layer (mil)", "Thickness", "Width"]),
    );
  });

  it("does not treat missing pallet geometry as ship-ready", () => {
    const result = computeListingQuality({
      ...completeHardwood,
      palletHeight: 0,
    });

    expect(result.shipReady).toBe(false);
    expect(result.missingByCategory.shipping).toContain("Pallet Dimensions");
  });
});

describe("generateListingTitle", () => {
  it("builds a readable wholesale title from product attributes", () => {
    expect(generateListingTitle(completeHardwood)).toBe(
      "Example Mill White Oak Matte Hardwood - 1,600 sq ft New Overstock",
    );
  });

  it("caps titles at 255 characters", () => {
    const title = generateListingTitle({
      ...completeHardwood,
      brand: "B".repeat(300),
    });

    expect(title.length).toBe(255);
    expect(title.endsWith("...")).toBe(true);
  });
});
