import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@react-email/render";
import WelcomeEmail from "@/emails/welcome";
import OrderConfirmationEmail, {
  formatOrderQuantity,
} from "@/emails/order-confirmation";
import OfferAcceptedEmail, {
  formatOfferExpiry,
} from "@/emails/offer-accepted";

describe("React Email runtime dependency", () => {
  it("renders a transactional email without relying on a nested optional peer", async () => {
    const html = await render(
      React.createElement(WelcomeEmail, {
        name: "Launch Test",
        role: "buyer",
        dashboardUrl: "https://example.com/buyer",
      }),
    );

    expect(html).toContain("Launch Test");
    expect(html).toContain("https://example.com/buyer");
  });

  it("renders order confirmation with sq ft unit and optional sales tax row", async () => {
    expect(formatOrderQuantity("2500")).toBe("2,500 sq ft");
    expect(formatOrderQuantity("2,500 sq ft")).toBe("2,500 sq ft");

    const html = await render(
      React.createElement(OrderConfirmationEmail, {
        buyerName: "Jordan",
        orderNumber: "PM-1001",
        listingTitle: "White Oak",
        quantity: "2500",
        pricePerSqFt: "$2.50",
        subtotal: "$6,250.00",
        buyerFee: "$187.50",
        taxAmount: "$500.00",
        fullFreightCharge: "$450.00",
        buyerFreightCharge: "$450.00",
        sellerShippingCredit: "$0.00",
        hasSellerShippingCredit: false,
        total: "$7,387.50",
        orderUrl: "https://example.com/buyer/orders/123",
      }),
    );

    expect(html).toContain("2,500 sq ft");
    expect(html).toContain("Sales tax:");
    expect(html).toContain("$500.00");
  });

  it("formats ISO UTC expiresAt timestamps cleanly in offer-accepted emails", async () => {
    const formatted = formatOfferExpiry("2026-08-01T18:00:00.000Z");
    expect(formatted).toContain("August 1, 2026");
    expect(formatted).not.toContain("2026-08-01T18:00:00.000Z");
    expect(formatOfferExpiry("March 1, 2026 at 3:00 PM EST")).toBe(
      "March 1, 2026 at 3:00 PM EST",
    );

    const html = await render(
      React.createElement(OfferAcceptedEmail, {
        buyerName: "Jordan",
        listingTitle: "White Oak",
        acceptedPrice: "$2.50/sq ft",
        quantity: "400 sq ft",
        estimatedTotal: "$1,000.00",
        checkoutUrl: "https://example.com/listings/1/checkout",
        expiresAt: "2026-08-01T18:00:00.000Z",
      }),
    );

    expect(html).toContain("August 1, 2026");
    expect(html).not.toContain("2026-08-01T18:00:00.000Z");
  });
});
