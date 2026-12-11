import {
  BASIS_POINTS_PER_UNIT,
  basisPointsToPercent,
  basisPointsToRate,
  CURRENT_COMMERCIAL_POLICY,
  type CommercialPolicy,
} from "@/lib/commercial-policy";

export interface OrderFeeBreakdown {
  buyerFee: number;
  totalCharge: number;
  sellerFee: number;
  sellerStripeFee: number;
  totalStripeFee: number;
  platformStripeFee: number;
  sellerPayout: number;
}

/**
 * Canonical marketplace fee policy for new orders.
 *
 * Historical orders keep their persisted fee amounts; these constants are only
 * used when calculating a new order or previewing one in the UI.
 */
export const BUYER_MARKETPLACE_FEE_RATE = basisPointsToRate(
  CURRENT_COMMERCIAL_POLICY.buyerMarketplaceFeeBps,
);
export const SELLER_MARKETPLACE_FEE_RATE = basisPointsToRate(
  CURRENT_COMMERCIAL_POLICY.sellerMarketplaceFeeBps,
);
export const PAYMENT_PROCESSING_RATE = basisPointsToRate(
  CURRENT_COMMERCIAL_POLICY.paymentProcessingRateBps,
);
export const PAYMENT_PROCESSING_FIXED_FEE =
  CURRENT_COMMERCIAL_POLICY.paymentProcessingFixedFeeCents / 100;

export const BUYER_MARKETPLACE_FEE_PERCENT =
  basisPointsToPercent(CURRENT_COMMERCIAL_POLICY.buyerMarketplaceFeeBps);
export const SELLER_MARKETPLACE_FEE_PERCENT =
  basisPointsToPercent(CURRENT_COMMERCIAL_POLICY.sellerMarketplaceFeeBps);

function normalizeMoney(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function toCents(value: number): number {
  return Math.round(normalizeMoney(value) * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

function applyBasisPointsCents(amountCents: number, basisPoints: number): number {
  return Math.round((amountCents * basisPoints) / BASIS_POINTS_PER_UNIT);
}

/**
 * Calculates the immutable financial snapshot for a new order.
 *
 * `buyerFreightCharge` is the freight included in the buyer's PaymentIntent.
 * `sellerFreightContribution` is the complementary freight amount deducted
 * from seller proceeds. The caller persists their sum separately as the full
 * booked freight (`orders.shippingPrice`).
 */
export function calculateOrderFees(
  subtotal: number,
  buyerFreightCharge: number,
  sellerFreightContribution = 0,
  policy: CommercialPolicy = CURRENT_COMMERCIAL_POLICY,
): OrderFeeBreakdown {
  const subtotalCents = toCents(subtotal);
  const buyerFreightCents = toCents(buyerFreightCharge);
  const sellerFreightCents = toCents(sellerFreightContribution);

  const buyerFeeCents = applyBasisPointsCents(
    subtotalCents,
    policy.buyerMarketplaceFeeBps,
  );
  const totalChargeCents = subtotalCents + buyerFreightCents + buyerFeeCents;
  const sellerFeeCents = applyBasisPointsCents(
    subtotalCents,
    policy.sellerMarketplaceFeeBps,
  );
  const sellerStripeFeeCents =
    applyBasisPointsCents(subtotalCents, policy.paymentProcessingRateBps) +
    policy.paymentProcessingFixedFeeCents;
  const totalStripeFeeCents =
    applyBasisPointsCents(totalChargeCents, policy.paymentProcessingRateBps) +
    policy.paymentProcessingFixedFeeCents;
  const platformStripeFeeCents = Math.max(
    0,
    totalStripeFeeCents - sellerStripeFeeCents,
  );
  const sellerPayoutCents =
    subtotalCents - sellerFeeCents - sellerStripeFeeCents - sellerFreightCents;

  return {
    buyerFee: fromCents(buyerFeeCents),
    totalCharge: fromCents(totalChargeCents),
    sellerFee: fromCents(sellerFeeCents),
    sellerStripeFee: fromCents(sellerStripeFeeCents),
    totalStripeFee: fromCents(totalStripeFeeCents),
    platformStripeFee: fromCents(platformStripeFeeCents),
    sellerPayout: fromCents(sellerPayoutCents),
  };
}

/**
 * Applies an authoritative, exclusive tax calculation to an already-resolved
 * commercial/freight fee snapshot. Tax increases the buyer charge and Stripe's
 * platform-absorbed processing cost, but never increases a platform-liable
 * seller transfer.
 */
export function applyPlatformLiableTaxToOrderFees(
  fees: OrderFeeBreakdown,
  taxAmount: number,
  policy: CommercialPolicy = CURRENT_COMMERCIAL_POLICY,
): OrderFeeBreakdown {
  const taxCents = toCents(taxAmount);
  const totalChargeCents = toCents(fees.totalCharge) + taxCents;
  const sellerStripeFeeCents = toCents(fees.sellerStripeFee);
  const totalStripeFeeCents =
    applyBasisPointsCents(totalChargeCents, policy.paymentProcessingRateBps) +
    policy.paymentProcessingFixedFeeCents;
  return {
    ...fees,
    totalCharge: fromCents(totalChargeCents),
    totalStripeFee: fromCents(totalStripeFeeCents),
    platformStripeFee: fromCents(
      Math.max(0, totalStripeFeeCents - sellerStripeFeeCents),
    ),
    // Platform tax liability is withheld from the later seller transfer.
    sellerPayout: fees.sellerPayout,
  };
}
