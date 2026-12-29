import { describe, expect, it } from "vitest";
import { resolveRole } from "@/lib/supabase/roles";
import { sanitizeRedirectPath } from "@/lib/auth/safe-redirect";
import { calculateOrderFees } from "@/lib/fees";
import { CURRENT_COMMERCIAL_POLICY } from "@/lib/commercial-policy";
import { maskUserForOrder } from "@/lib/contact-masking";
import { isListingVisibleToBuyers } from "@/lib/listing-freshness";
import { computeListingQuality } from "@/lib/listing-quality";
import { isValidTransition } from "@/server/services/order-transitions";
import { isProviderConfirmedPickup } from "@/server/services/payout-eligibility";
import { getRefundEligibility } from "@/lib/refund-eligibility";
import { isStripeConnectAccountReady } from "@/server/services/stripe-connect-policy";

const seller = {
  id: "seller-1",
  name: "Real Seller",
  businessName: "Secret Mill LLC",
  email: "seller@example.com",
  phone: "555-0100",
  role: "seller",
  businessCity: "Denver",
  businessState: "CO",
};

describe("core marketplace paths", () => {
  it("resolves roles only from server-controlled app metadata", () => {
    expect(resolveRole({ app_metadata: { role: "buyer" } })).toBe("buyer");
    expect(resolveRole({ app_metadata: { role: "seller" } })).toBe("seller");
    expect(
      resolveRole({
        app_metadata: {},
        user_metadata: { role: "admin" },
      } as { app_metadata: Record<string, unknown> }),
    ).toBeNull();
  });

  it("rejects open redirects after login", () => {
    expect(sanitizeRedirectPath("/seller/listings", "/")).toBe(
      "/seller/listings",
    );
    expect(sanitizeRedirectPath("https://evil.example", "/")).toBe("/");
    expect(sanitizeRedirectPath("//evil.example", "/")).toBe("/");
  });

  it("prices a new order from the current 5/5 commercial policy", () => {
    const fees = calculateOrderFees(1_000, 200);

    expect(CURRENT_COMMERCIAL_POLICY.buyerMarketplaceFeeBps).toBe(500);
    expect(CURRENT_COMMERCIAL_POLICY.sellerMarketplaceFeeBps).toBe(500);
    expect(fees.buyerFee).toBe(50);
    expect(fees.totalCharge).toBe(1_250);
    expect(fees.sellerFee).toBe(50);
    expect(fees.sellerStripeFee).toBe(29.3);
    expect(fees.sellerPayout).toBe(920.7);
  });

  it("hides counterparty identity until the order is delivered", () => {
    const pending = maskUserForOrder(seller, "pending", false);
    const delivered = maskUserForOrder(seller, "delivered", false);

    expect(pending.email).toBeNull();
    expect(pending.businessName).toBeNull();
    expect(pending.name).toMatch(/^Verified /);
    expect(delivered.email).toBe(seller.email);
    expect(delivered.businessName).toBe(seller.businessName);
  });

  it("shows only fresh, confirmed, in-stock listings from verified sellers", () => {
    const now = new Date("2026-12-29T00:00:00.000Z");
    const visible = {
      status: "active",
      lastConfirmedAt: "2026-12-20T00:00:00.000Z",
      confirmationDueAt: "2027-01-03T00:00:00.000Z",
      expiresAt: null,
      totalSqFt: 1200,
      seller: { active: true, verificationStatus: "verified" },
      now,
    };

    expect(isListingVisibleToBuyers(visible)).toBe(true);
    expect(isListingVisibleToBuyers({ ...visible, status: "draft" })).toBe(
      false,
    );
    expect(
      isListingVisibleToBuyers({
        ...visible,
        seller: { active: true, verificationStatus: "pending" },
      }),
    ).toBe(false);
    expect(isListingVisibleToBuyers({ ...visible, totalSqFt: 0 })).toBe(false);
  });

  it("requires listing quality inputs before a lot is ship-ready", () => {
    expect(computeListingQuality({ photoCount: 1 }).shipReady).toBe(false);
    expect(
      computeListingQuality({
        locationZip: "80202",
        palletWeight: 1000,
        palletLength: 48,
        palletWidth: 40,
        palletHeight: 48,
        totalSqFt: 800,
      }).shipReady,
    ).toBe(true);
  });

  it("allows the seller fulfillment path and blocks skipped statuses", () => {
    expect(isValidTransition("pending", "confirmed")).toBe(true);
    expect(isValidTransition("confirmed", "processing")).toBe(true);
    expect(isValidTransition("processing", "shipped")).toBe(true);
    expect(isValidTransition("shipped", "delivered")).toBe(true);
    expect(isValidTransition("pending", "shipped")).toBe(false);
    expect(isValidTransition("delivered", "cancelled")).toBe(false);
  });

  it("releases seller transfer only after provider-confirmed pickup", () => {
    expect(
      isProviderConfirmedPickup({
        orderId: "order-1",
        pickedUpAt: "2026-12-29T12:00:00.000Z",
        pickupConfirmed: true,
        source: "priority1",
      }),
    ).toBe(true);
    expect(
      isProviderConfirmedPickup({
        orderId: "order-1",
        pickedUpAt: "2026-12-29T12:00:00.000Z",
        pickupConfirmed: true,
        source: "manual" as never,
      }),
    ).toBe(false);
  });

  it("allows refunds only against a captured remaining balance", () => {
    expect(
      getRefundEligibility({
        paymentStatus: "succeeded",
        stripePaymentIntentId: "pi_123",
        stripeTransferId: null,
        totalPrice: 100,
        refundedAmount: 0,
      }).canRefund,
    ).toBe(true);
    expect(
      getRefundEligibility({
        paymentStatus: "pending",
        stripePaymentIntentId: "pi_123",
        stripeTransferId: null,
        totalPrice: 100,
        refundedAmount: 0,
      }).canRefund,
    ).toBe(false);
  });

  it("requires a Connect account that can receive transfers", () => {
    expect(
      isStripeConnectAccountReady({
        charges_enabled: true,
        payouts_enabled: true,
        capabilities: { transfers: "active" },
      }),
    ).toBe(true);
    expect(
      isStripeConnectAccountReady({
        charges_enabled: true,
        payouts_enabled: false,
        capabilities: { transfers: "active" },
      }),
    ).toBe(false);
  });
});
