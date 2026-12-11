import { describe, expect, it, vi } from "vitest";
import {
  calculateInventoryAfterRelease,
  calculateInventoryAfterReservation,
  calculatePalletsAfterRelease,
  calculatePalletsAfterReservation,
  releaseReservedInventory,
  resolveListingMinimumOrderQuantitySqFt,
} from "../inventory-reservation";

describe("calculateInventoryAfterReservation", () => {
  it("persists zero availability for a full-lot reservation", () => {
    expect(
      calculateInventoryAfterReservation({
        availableQuantity: 1_000,
        reservedQuantity: 1_000,
      }),
    ).toEqual({
      remainingQuantity: 0,
      status: "sold",
    });
  });

  it("keeps only the unreserved quantity available for a partial reservation", () => {
    expect(
      calculateInventoryAfterReservation({
        availableQuantity: 2_000,
        reservedQuantity: 750,
      }),
    ).toEqual({
      remainingQuantity: 1_250,
      status: "active",
    });
  });

  it("treats sub-scale floating point residue as a full-lot reservation", () => {
    expect(
      calculateInventoryAfterReservation({
        availableQuantity: 1_000,
        reservedQuantity: 999.99999,
      }),
    ).toEqual({
      remainingQuantity: 0,
      status: "sold",
    });
  });

  it("rejects a reservation larger than the available quantity", () => {
    expect(() =>
      calculateInventoryAfterReservation({
        availableQuantity: 500,
        reservedQuantity: 501,
      }),
    ).toThrow("Reserved quantity exceeds available inventory");
  });
});

describe("calculateInventoryAfterRelease", () => {
  it("restores a full-lot reservation from zero availability exactly once", () => {
    expect(
      calculateInventoryAfterRelease({
        availableQuantity: 0,
        reservedQuantity: 1_000,
        listingStatus: "sold",
      }),
    ).toBe(1_000);
  });

  it("restores a partial reservation to the remaining available inventory", () => {
    expect(
      calculateInventoryAfterRelease({
        availableQuantity: 1_250,
        reservedQuantity: 750,
        listingStatus: "active",
      }),
    ).toBe(2_000);
  });

  it("does not double legacy full-lot inventory left on a sold listing", () => {
    expect(
      calculateInventoryAfterRelease({
        availableQuantity: 1_000,
        reservedQuantity: 1_000,
        listingStatus: "sold",
      }),
    ).toBe(1_000);
  });
});

describe("M-5 residual MOQ, proportional pallets, and expired release", () => {
  it("allows purchasing the entire remaining lot when 0 < totalSqFt < moq", () => {
    expect(
      resolveListingMinimumOrderQuantitySqFt({
        moq: 500,
        moqUnit: "sqft",
        sqFtPerBox: 20,
        boxesPerPallet: 30,
        totalSqFt: 300,
      }),
    ).toBe(300);

    expect(
      resolveListingMinimumOrderQuantitySqFt({
        moq: 500,
        moqUnit: "sqft",
        sqFtPerBox: 20,
        boxesPerPallet: 30,
        totalSqFt: 1_200,
      }),
    ).toBe(500);
  });

  it("updates totalPallets proportionally on reserve and release, preserving >= 1 when remaining > 0", () => {
    expect(
      calculatePalletsAfterReservation({
        currentPallets: 10,
        availableQuantity: 1_000,
        remainingQuantity: 400,
      }),
    ).toBe(4);
    expect(
      calculatePalletsAfterReservation({
        currentPallets: 10,
        availableQuantity: 1_000,
        remainingQuantity: 20,
      }),
    ).toBe(1);
    expect(
      calculatePalletsAfterReservation({
        currentPallets: 10,
        availableQuantity: 1_000,
        remainingQuantity: 0,
      }),
    ).toBe(0);
    expect(
      calculatePalletsAfterRelease({
        currentPallets: 4,
        availableQuantity: 400,
        restoredQuantity: 1_000,
        listingStatus: "active",
      }),
    ).toBe(10);
  });

  it("marks a sold listing expired instead of active when releasing after expiresAt", async () => {
    const listingUpdates: Array<Record<string, unknown>> = [];
    const tx = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          innerJoin: vi.fn(() => ({
            for: vi.fn().mockResolvedValue([
              {
                orderId: "order-1",
                listingId: "listing-1",
                quantitySqFt: 1_000,
                orderStatus: "cancelled",
                orderNotes: null,
                inventoryReleasedAt: null,
                shippingBookingSnapshot: null,
                listingTotalSqFt: 0,
                listingStatus: "sold",
                listingTotalPallets: 0,
                listingSqFtPerBox: 20,
                listingBoxesPerPallet: 25,
                listingExpiresAt: new Date("2020-01-01T00:00:00.000Z"),
              },
            ]),
          })),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn((values: Record<string, unknown>) => {
          listingUpdates.push(values);
          return {
            where: vi.fn().mockResolvedValue([]),
          };
        }),
      })),
    };

    const result = await releaseReservedInventory({
      db: tx as never,
      orderId: "order-1",
      reason: "order_expired",
    });

    expect(result.released).toBe(true);
    expect(listingUpdates[0]).toEqual(
      expect.objectContaining({
        totalSqFt: 1_000,
        totalPallets: 2,
        status: "expired",
      }),
    );
  });
});
