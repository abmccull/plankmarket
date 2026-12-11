// src/server/services/__tests__/order-transitions.test.ts
//
// Tests the order status state machine extracted from order.ts.
// Covers valid transitions, invalid transitions, and edge cases.

import { describe, it, expect } from "vitest";
import {
  VALID_STATUS_TRANSITIONS,
  canApplyPaymentIntentCanceled,
  canApplyPaymentIntentFailed,
  canApplyPaymentIntentProcessing,
  canApplyPaymentIntentSucceeded,
  canSellerUpdateOrderStatus,
  isStripePaymentIntentCancelable,
  isValidTransition,
} from "../order-transitions";

// ---------------------------------------------------------------------------
// Valid transitions (8 tests)
// ---------------------------------------------------------------------------
describe("isValidTransition — valid transitions", () => {
  it("allows pending -> confirmed", () => {
    expect(isValidTransition("pending", "confirmed")).toBe(true);
  });

  it("allows pending -> cancelled", () => {
    expect(isValidTransition("pending", "cancelled")).toBe(true);
  });

  it("allows confirmed -> processing", () => {
    expect(isValidTransition("confirmed", "processing")).toBe(true);
  });

  it("allows confirmed -> cancelled", () => {
    expect(isValidTransition("confirmed", "cancelled")).toBe(true);
  });

  it("allows processing -> shipped", () => {
    expect(isValidTransition("processing", "shipped")).toBe(true);
  });

  it("allows processing -> cancelled", () => {
    expect(isValidTransition("processing", "cancelled")).toBe(true);
  });

  it("allows shipped -> delivered", () => {
    expect(isValidTransition("shipped", "delivered")).toBe(true);
  });

  it("allows delivered -> refunded", () => {
    expect(isValidTransition("delivered", "refunded")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Invalid transitions (8 tests)
// ---------------------------------------------------------------------------
describe("isValidTransition — invalid transitions", () => {
  it("rejects pending -> shipped (skipping intermediate statuses)", () => {
    expect(isValidTransition("pending", "shipped")).toBe(false);
  });

  it("rejects pending -> delivered (skipping intermediate statuses)", () => {
    expect(isValidTransition("pending", "delivered")).toBe(false);
  });

  it("rejects confirmed -> delivered (skipping processing/shipped)", () => {
    expect(isValidTransition("confirmed", "delivered")).toBe(false);
  });

  it("rejects shipped -> confirmed (backward transition)", () => {
    expect(isValidTransition("shipped", "confirmed")).toBe(false);
  });

  it("rejects delivered -> pending (backward transition)", () => {
    expect(isValidTransition("delivered", "pending")).toBe(false);
  });

  it("rejects cancelled -> confirmed (terminal status)", () => {
    expect(isValidTransition("cancelled", "confirmed")).toBe(false);
  });

  it("rejects cancelled -> cancelled (terminal self-transition)", () => {
    expect(isValidTransition("cancelled", "cancelled")).toBe(false);
  });

  it("rejects refunded -> pending (terminal status)", () => {
    expect(isValidTransition("refunded", "pending")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Edge cases (4 tests)
// ---------------------------------------------------------------------------
describe("isValidTransition — edge cases", () => {
  it("rejects same-status transition (pending -> pending)", () => {
    expect(isValidTransition("pending", "pending")).toBe(false);
  });

  it("returns false for an unknown source status", () => {
    expect(isValidTransition("unknown_status", "confirmed")).toBe(false);
  });

  it("returns false for an empty string source status", () => {
    expect(isValidTransition("", "confirmed")).toBe(false);
  });

  it("VALID_STATUS_TRANSITIONS defines all 7 statuses", () => {
    const expectedStatuses = [
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered",
      "cancelled",
      "refunded",
    ];
    expect(Object.keys(VALID_STATUS_TRANSITIONS).sort()).toEqual(
      expectedStatuses.sort(),
    );
  });
});

describe("canSellerUpdateOrderStatus", () => {
  it("rejects pending -> confirmed before payment succeeds", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "pending",
        nextStatus: "confirmed",
        paymentStatus: "pending",
      }),
    ).toBe(false);
  });

  it("allows pending -> confirmed after payment succeeds", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "pending",
        nextStatus: "confirmed",
        paymentStatus: "succeeded",
      }),
    ).toBe(true);
  });

  it("rejects seller cancellation once payment has succeeded", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "confirmed",
        nextStatus: "cancelled",
        paymentStatus: "succeeded",
      }),
    ).toBe(false);
  });

  it("allows seller cancellation while the order is still unpaid", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "pending",
        nextStatus: "cancelled",
        paymentStatus: "pending",
      }),
    ).toBe(true);
  });

  it("rejects fulfillment transitions before payment succeeds", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "confirmed",
        nextStatus: "processing",
        paymentStatus: "pending",
      }),
    ).toBe(false);
  });

  it("blocks seller cancellation for processing, refund_pending, reconciliation_required, and paid orders (H-8)", () => {
    for (const paymentStatus of [
      "processing",
      "refund_pending",
      "reconciliation_required",
      "paid",
      "refunded",
    ]) {
      expect(
        canSellerUpdateOrderStatus({
          currentStatus: "pending",
          nextStatus: "cancelled",
          paymentStatus,
        }),
      ).toBe(false);
    }
  });

  it("blocks all seller transitions when escrowStatus is disputed (H-8)", () => {
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "confirmed",
        nextStatus: "processing",
        paymentStatus: "succeeded",
        escrowStatus: "disputed",
      }),
    ).toBe(false);
    expect(
      canSellerUpdateOrderStatus({
        currentStatus: "pending",
        nextStatus: "cancelled",
        paymentStatus: "pending",
        escrowStatus: "disputed",
      }),
    ).toBe(false);
  });
});

const basePaymentState = {
  orderStatus: "pending",
  paymentStatus: "pending",
  storedPaymentIntentId: "pi_expected",
  eventPaymentIntentId: "pi_expected",
  inventoryReleasedAt: null,
};

describe("PaymentIntent transition guards", () => {
  it("accepts a matching success only while the pending inventory is reserved", () => {
    expect(canApplyPaymentIntentSucceeded(basePaymentState)).toBe(true);
    expect(
      canApplyPaymentIntentSucceeded({
        ...basePaymentState,
        inventoryReleasedAt: new Date(),
      }),
    ).toBe(false);
  });

  it("rejects success from a different PaymentIntent", () => {
    expect(
      canApplyPaymentIntentSucceeded({
        ...basePaymentState,
        eventPaymentIntentId: "pi_unrelated",
      }),
    ).toBe(false);
  });

  it("does not let late events regress terminal or captured orders", () => {
    expect(
      canApplyPaymentIntentFailed({
        ...basePaymentState,
        paymentStatus: "succeeded",
      }),
    ).toBe(false);
    expect(
      canApplyPaymentIntentProcessing({
        ...basePaymentState,
        orderStatus: "cancelled",
      }),
    ).toBe(false);
    expect(
      canApplyPaymentIntentCanceled({
        ...basePaymentState,
        paymentStatus: "partially_refunded",
      }),
    ).toBe(false);
  });

  it("treats failed attempts as retryable until explicit cancellation", () => {
    expect(
      canApplyPaymentIntentProcessing({
        ...basePaymentState,
        paymentStatus: "failed",
      }),
    ).toBe(true);
    expect(
      canApplyPaymentIntentSucceeded({
        ...basePaymentState,
        paymentStatus: "failed",
      }),
    ).toBe(true);
  });

  it("allows only Stripe statuses that can be safely cancelled", () => {
    expect(isStripePaymentIntentCancelable("requires_payment_method")).toBe(
      true,
    );
    expect(isStripePaymentIntentCancelable("requires_action")).toBe(true);
    expect(isStripePaymentIntentCancelable("processing")).toBe(false);
    expect(isStripePaymentIntentCancelable("succeeded")).toBe(false);
  });
});
