import type { Database } from "@/server/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

const providerMocks = vi.hoisted(() => ({
  retrievePaymentIntent: vi.fn(),
  createRefund: vi.fn(),
  retrieveCharge: vi.fn(),
  retrieveTransfer: vi.fn(),
  createReversal: vi.fn(),
  findTransfer: vi.fn(),
  cancelShipment: vi.fn(),
  releaseInventory: vi.fn(),
  openReconciliationCase: vi.fn(),
  resolveReconciliationCaseByKey: vi.fn(),
}));

vi.mock("@/env", () => ({
  env: {
    STRIPE_SECRET_KEY: "sk_test_dummy",
  },
}));

vi.mock("@/lib/stripe", () => ({
  stripe: {
    paymentIntents: { retrieve: providerMocks.retrievePaymentIntent },
    refunds: { create: providerMocks.createRefund },
    charges: { retrieve: providerMocks.retrieveCharge },
    transfers: {
      retrieve: providerMocks.retrieveTransfer,
      createReversal: providerMocks.createReversal,
    },
  },
}));

vi.mock("../stripe-order-transfer", () => ({
  findStripeTransferForOrder: providerMocks.findTransfer,
}));

vi.mock("../inventory-reservation", () => ({
  releaseReservedInventory: providerMocks.releaseInventory,
}));

vi.mock("../shipment-cancellation", () => ({
  cancelPriority1ShipmentForOrder: providerMocks.cancelShipment,
  ShipmentCancellationError: class ShipmentCancellationError extends Error {},
}));

vi.mock("../reconciliation-cases", () => ({
  openReconciliationCase: providerMocks.openReconciliationCase,
  resolveReconciliationCaseByKey:
    providerMocks.resolveReconciliationCaseByKey,
}));

import {
  calculateRefundAllocationSnapshot,
  calculateTargetTransferReversalCents,
  canIssuePartialOrderRefund,
  ManualFreightAllocationRequiredError,
  processOrderRefund,
  reconcileOrderRefundLifecycleFromStripe,
  reconcileOrderRefundFromStripe,
  requiresManualFreightAllocation,
  reverseOrderTransferForDispute,
  shouldReleaseInventoryOnRefund,
} from "../refund";

const baseOrder = {
  id: "00000000-0000-4000-8000-000000000001",
  orderNumber: "PM-TEST-001",
  createdAt: new Date("2026-07-30T12:00:00.000Z"),
  buyerId: "00000000-0000-4000-8000-000000000002",
  sellerId: "00000000-0000-4000-8000-000000000003",
  sellerStripeAccountId: "acct_seller",
  subtotal: 80,
  buyerFee: 5,
  sellerFee: 4,
  buyerFreightCharge: 15,
  sellerStripeFee: 1,
  totalPrice: 100,
  sellerPayout: 75,
  status: "delivered" as const,
  paymentStatus: "succeeded",
  escrowStatus: "released",
  stripePaymentIntentId: "pi_order",
  stripeTransferId: "tr_order",
  stripeTransferReversalId: null,
  transferReversedAmount: 0,
  refundedAmount: null,
  sellerFreightContribution: 0,
  notes: null,
};

type MockRefundOrder = Omit<
  typeof baseOrder,
  | "status"
  | "stripeTransferId"
  | "stripeTransferReversalId"
  | "refundedAmount"
> & {
  status:
    | "pending"
    | "confirmed"
    | "processing"
    | "shipped"
    | "delivered"
    | "cancelled"
    | "refunded";
  stripeTransferId: string | null;
  stripeTransferReversalId: string | null;
  refundedAmount: number | null;
};

const sellerFundedOrder: MockRefundOrder = {
  ...baseOrder,
  sellerPayout: 65,
  sellerFreightContribution: 10,
};

function createMockDatabase(
  order: MockRefundOrder,
  adminUsers: Array<{ id: string }> = [{ id: "admin-1" }],
  stripeDispute: { id: string; status: string; source: string } | null = null,
  orderLookup:
    | { id: string; stripePaymentIntentId: string | null }
    | null = {
    id: order.id,
    stripePaymentIntentId: order.stripePaymentIntentId,
  },
) {
  const currentOrder = { ...order };
  const updateSets: Array<Record<string, unknown>> = [];
  const insertedValues: unknown[] = [];
  const tx = {
    select: vi.fn((selection: Record<string, unknown>) => {
      if ("orderNumber" in selection) {
        return {
          from: vi.fn(() => ({
            where: vi.fn(() => ({
              for: vi.fn().mockResolvedValue([currentOrder]),
            })),
          })),
        };
      }
      if ("stripeAccountId" in selection) {
        return {
          from: vi.fn(() => ({
            where: vi.fn().mockResolvedValue([
              { stripeAccountId: currentOrder.sellerStripeAccountId },
            ]),
          })),
        };
      }
      if ("source" in selection) {
        return {
          from: vi.fn(() => ({
            where: vi.fn(() => ({
              for: vi.fn().mockResolvedValue(
                stripeDispute ? [stripeDispute] : [],
              ),
            })),
          })),
        };
      }
      return {
        from: vi.fn(() => ({
          where: vi.fn().mockResolvedValue(adminUsers),
        })),
      };
    }),
    update: vi.fn(() => ({
      set: vi.fn((values: Record<string, unknown>) => {
        updateSets.push(values);
        Object.assign(currentOrder, values);
        return { where: vi.fn().mockResolvedValue([]) };
      }),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((values: unknown) => {
        insertedValues.push(values);
        return Promise.resolve([]);
      }),
    })),
  };
  const db = {
    query: {
      orders: {
        findFirst: vi.fn().mockResolvedValue(orderLookup),
      },
    },
    transaction: vi.fn(
      (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    ),
    update: tx.update,
  } as unknown as Database;

  return { db, tx, updateSets, insertedValues };
}

function matchingTransfer(
  orderId = baseOrder.id,
  transferId = "tr_order",
  amount = 7_500,
  overrides: Partial<{
    amount_reversed: number;
    currency: string;
    destination: string | null;
    metadata: Record<string, string>;
    source_transaction: string | null;
    transfer_group: string | null;
  }> = {},
) {
  return {
    id: transferId,
    metadata: { orderId, ...(overrides.metadata ?? {}) },
    currency: overrides.currency ?? "usd",
    amount,
    amount_reversed: overrides.amount_reversed ?? 0,
    destination: overrides.destination ?? baseOrder.sellerStripeAccountId,
    source_transaction: overrides.source_transaction ?? "ch_order",
    transfer_group: overrides.transfer_group ?? `order_${orderId}`,
    reversals: { data: [] },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  providerMocks.retrievePaymentIntent.mockResolvedValue({
    id: "pi_order",
    amount: 10_000,
    currency: "usd",
    metadata: { orderId: baseOrder.id },
    latest_charge: "ch_order",
  });
  providerMocks.createRefund.mockResolvedValue({
    id: "re_order",
    status: "succeeded",
    amount: 2_500,
    charge: "ch_order",
    payment_intent: "pi_order",
    metadata: {
      orderId: baseOrder.id,
      cumulativeRefundCents: "2500",
    },
  });
  providerMocks.retrieveCharge.mockResolvedValue({
    id: "ch_order",
    amount_refunded: 2_500,
  });
  providerMocks.retrieveTransfer.mockResolvedValue(matchingTransfer());
  providerMocks.createReversal.mockResolvedValue({
    id: "trr_order",
    amount: 7_500,
  });
  providerMocks.findTransfer.mockResolvedValue(undefined);
  providerMocks.cancelShipment.mockResolvedValue(undefined);
  providerMocks.releaseInventory.mockResolvedValue(undefined);
});

describe("shouldReleaseInventoryOnRefund", () => {
  it("releases inventory for full refunds before shipment", () => {
    expect(
      shouldReleaseInventoryOnRefund({
        orderStatus: "confirmed",
        isFullRefund: true,
      }),
    ).toBe(true);
  });

  it("does not release inventory for partial refunds", () => {
    expect(
      shouldReleaseInventoryOnRefund({
        orderStatus: "confirmed",
        isFullRefund: false,
      }),
    ).toBe(false);
  });

  it("does not release inventory after shipment", () => {
    expect(
      shouldReleaseInventoryOnRefund({
        orderStatus: "shipped",
        isFullRefund: true,
      }),
    ).toBe(false);
  });

  it("does not release inventory after delivery", () => {
    expect(
      shouldReleaseInventoryOnRefund({
        orderStatus: "delivered",
        isFullRefund: true,
      }),
    ).toBe(false);
  });
});

describe("canIssuePartialOrderRefund", () => {
  it("blocks partial refunds before a seller transfer exists", () => {
    expect(
      canIssuePartialOrderRefund({
        stripeTransferId: null,
      }),
    ).toBe(false);
  });

  it("allows partial refunds once seller payout exists", () => {
    expect(
      canIssuePartialOrderRefund({
        stripeTransferId: "tr_123",
      }),
    ).toBe(true);
  });
});

describe("direct partial refund transfer recovery", () => {
  it("blocks a partial refund before payout after checking for an orphan transfer", async () => {
    const order = {
      ...baseOrder,
      stripeTransferId: null,
      escrowStatus: "held",
    };
    const { db } = createMockDatabase(order);

    await expect(
      processOrderRefund({
        db,
        orderId: order.id,
        amountCents: 2_500,
        reason: "partial adjustment",
      }),
    ).rejects.toThrow(
      "Partial refunds are not supported before seller payout",
    );

    expect(providerMocks.findTransfer).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: order.id,
        orderCreatedAt: order.createdAt,
      }),
    );
    expect(providerMocks.retrieveTransfer).not.toHaveBeenCalled();
    expect(providerMocks.createRefund).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).not.toHaveBeenCalled();
  });

  it("allows a proportional partial refund after a locally recorded payout", async () => {
    providerMocks.createReversal.mockResolvedValue({
      id: "trr_partial",
      amount: 1_875,
    });
    const { db, updateSets } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        amountCents: 2_500,
        reason: "partial adjustment",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        refundId: "re_order",
        amountRefunded: 25,
        transferReversalId: "trr_partial",
        state: "succeeded",
        providerStatus: "succeeded",
      }),
    );
    expect(
      providerMocks.resolveReconciliationCaseByKey,
    ).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-failure:${baseOrder.id}`,
      }),
    );

    expect(providerMocks.retrieveTransfer).toHaveBeenCalledWith("tr_order");
    expect(providerMocks.findTransfer).not.toHaveBeenCalled();
    expect(providerMocks.createRefund).toHaveBeenCalledTimes(1);
    expect(providerMocks.createReversal).toHaveBeenCalledWith(
      "tr_order",
      expect.objectContaining({ amount: 1_875 }),
      expect.objectContaining({
        idempotencyKey: `order-transfer-reversal:${baseOrder.id}:1875`,
      }),
    );
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        escrowStatus: "released",
        stripeTransferId: "tr_order",
        transferReversedAmount: 18.75,
      }),
    );
  });

  it("recovers and persists an orphan transfer before issuing a partial refund", async () => {
    const order = {
      ...baseOrder,
      stripeTransferId: null,
      escrowStatus: "held",
    };
    providerMocks.findTransfer.mockResolvedValue(
      matchingTransfer(order.id, "tr_orphan"),
    );
    providerMocks.createReversal.mockResolvedValue({
      id: "trr_orphan_partial",
      amount: 1_875,
    });
    const { db, updateSets } = createMockDatabase(order);

    await expect(
      processOrderRefund({
        db,
        orderId: order.id,
        amountCents: 2_500,
        reason: "partial adjustment",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        refundId: "re_order",
        amountRefunded: 25,
        transferReversalId: "trr_orphan_partial",
        state: "succeeded",
        providerStatus: "succeeded",
      }),
    );

    expect(providerMocks.findTransfer).toHaveBeenCalledTimes(1);
    expect(providerMocks.retrieveTransfer).not.toHaveBeenCalled();
    expect(providerMocks.createRefund).toHaveBeenCalledTimes(1);
    expect(providerMocks.createReversal).toHaveBeenCalledWith(
      "tr_orphan",
      expect.objectContaining({ amount: 1_875 }),
      expect.objectContaining({
        idempotencyKey: `order-transfer-reversal:${order.id}:1875`,
      }),
    );
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        escrowStatus: "released",
        stripeTransferId: "tr_orphan",
        transferReversedAmount: 18.75,
      }),
    );
  });

  it("does not refund or reverse funds when transfer history is incomplete", async () => {
    const order = { ...baseOrder, stripeTransferId: null, escrowStatus: "held" };
    providerMocks.findTransfer.mockRejectedValue(new Error("history is incomplete"));
    const { db } = createMockDatabase(order);
    await expect(processOrderRefund({ db, orderId: order.id, amountCents: 2_500 }))
      .rejects.toThrow("history is incomplete");
    expect(providerMocks.createRefund).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).not.toHaveBeenCalled();
  });

  it("rejects a mismatched orphan transfer before creating a refund", async () => {
    const order = {
      ...baseOrder,
      stripeTransferId: null,
      escrowStatus: "held",
    };
    providerMocks.findTransfer.mockResolvedValue(
      matchingTransfer("wrong-order", "tr_orphan"),
    );
    const { db } = createMockDatabase(order);

    await expect(
      processOrderRefund({
        db,
        orderId: order.id,
        amountCents: 2_500,
      }),
    ).rejects.toThrow(
      `Stored seller transfer does not match order ${order.id}`,
    );

    expect(providerMocks.createRefund).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).not.toHaveBeenCalled();
  });

  it("rejects a corrupted stored transfer before creating a refund", async () => {
    providerMocks.retrieveTransfer.mockResolvedValue(
      matchingTransfer(baseOrder.id, "tr_order", 7_500, {
        destination: "acct_wrong",
      }),
    );
    const { db } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        amountCents: 2_500,
      }),
    ).rejects.toThrow(
      `Stored seller transfer does not match order ${baseOrder.id}`,
    );

    expect(providerMocks.createRefund).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).not.toHaveBeenCalled();
  });

  it("does not persist local refund success when Stripe refund succeeds but transfer reversal fails, and webhook reconciliation can recover", async () => {
    providerMocks.createReversal
      .mockRejectedValueOnce(new Error("transfer reversal failed"))
      .mockResolvedValueOnce({
        id: "trr_recovered",
        amount: 1_875,
      });
    const { db, updateSets, insertedValues } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        amountCents: 2_500,
        reason: "partial adjustment",
      }),
    ).rejects.toThrow("transfer reversal failed");
    expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-failure:${baseOrder.id}`,
        type: "refund_failure",
        severity: "critical",
      }),
    );

    expect(providerMocks.createRefund).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).toHaveBeenCalledTimes(1);
    expect(updateSets).toHaveLength(0);
    expect(insertedValues).toHaveLength(0);

    await expect(
      reconcileOrderRefundFromStripe({
        db,
        orderId: baseOrder.id,
        refundedAmountCents: 2_500,
        stripeRefundId: "re_order",
        reason: "Stripe refund webhook reconciliation",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        updated: true,
        manualReviewRequired: false,
        manualAllocationRequired: false,
      }),
    );
    expect(
      providerMocks.resolveReconciliationCaseByKey,
    ).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-reconciliation:${baseOrder.id}`,
      }),
    );

    expect(providerMocks.createReversal).toHaveBeenCalledTimes(2);
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "partially_refunded",
        escrowStatus: "released",
        sellerPayout: 56.25,
        refundedAmount: 25,
        transferReversedAmount: 18.75,
      }),
    );
  });

  it("records a pending Stripe refund without applying local terminal effects", async () => {
    providerMocks.createRefund.mockResolvedValue({
      id: "re_pending",
      status: "pending",
      amount: 2_500,
      charge: "ch_order",
      payment_intent: "pi_order",
      metadata: {
        orderId: baseOrder.id,
        cumulativeRefundCents: "2500",
      },
    });
    const { db, updateSets, insertedValues } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        amountCents: 2_500,
        reason: "pending refund",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        refundId: "re_pending",
        amountRefunded: 25,
        state: "refund_pending",
        providerStatus: "pending",
      }),
    );

    expect(providerMocks.createReversal).toHaveBeenCalledTimes(1);
    expect(insertedValues).toHaveLength(0);
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "refund_pending",
        stripeRefundId: "re_pending",
      }),
    );
  });

  it.each([
    ["requires_action"],
    ["failed"],
    ["canceled"],
  ])(
    "records a %s Stripe refund as reconciliation required",
    async (providerStatus) => {
      providerMocks.createRefund.mockResolvedValue({
        id: `re_${providerStatus}`,
        status: providerStatus,
        amount: 2_500,
        charge: "ch_order",
        payment_intent: "pi_order",
        metadata: {
          orderId: baseOrder.id,
          cumulativeRefundCents: "2500",
        },
      });
      const { db, updateSets } = createMockDatabase(baseOrder);

      await expect(
        processOrderRefund({
          db,
          orderId: baseOrder.id,
          amountCents: 2_500,
          reason: "operator refund",
        }),
      ).resolves.toEqual(
        expect.objectContaining({
          refundId: `re_${providerStatus}`,
          amountRefunded: 25,
          state: "reconciliation_required",
          providerStatus,
        }),
      );

      expect(providerMocks.createReversal).toHaveBeenCalledTimes(1);
      expect(updateSets[0]).toEqual(
        expect.objectContaining({
          paymentStatus: "reconciliation_required",
          stripeRefundId: `re_${providerStatus}`,
        }),
      );
      expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
        db,
        expect.objectContaining({
          caseKey: `refund-reconciliation:${baseOrder.id}`,
          details: expect.objectContaining({ providerStatus }),
        }),
      );
    },
  );

  it("replays a succeeded refund lifecycle idempotently before a later charge webhook", async () => {
    const { db } = createMockDatabase({
      ...baseOrder,
      paymentStatus: "refund_pending",
    });

    await expect(
      reconcileOrderRefundLifecycleFromStripe({
        db,
        refund: {
          id: "re_pending",
          status: "succeeded",
          amount: 2_500,
          charge: "ch_order",
          payment_intent: "pi_order",
          metadata: {
            orderId: baseOrder.id,
            cumulativeRefundCents: "2500",
          },
        } as never,
        reason: "Stripe refund.updated reconciliation",
      }),
    ).resolves.toEqual({
      orderId: baseOrder.id,
      state: "succeeded",
      updated: true,
    });

    await expect(
      reconcileOrderRefundLifecycleFromStripe({
        db,
        refund: {
          id: "re_pending",
          status: "succeeded",
          amount: 2_500,
          charge: "ch_order",
          payment_intent: "pi_order",
          metadata: {
            orderId: baseOrder.id,
            cumulativeRefundCents: "2500",
          },
        } as never,
        reason: "Stripe refund.updated replay",
      }),
    ).resolves.toEqual({
      orderId: baseOrder.id,
      state: "succeeded",
      updated: false,
    });
  });

  it("prefers the provider charge refunded total over stale metadata drift", async () => {
    providerMocks.retrieveCharge.mockResolvedValueOnce({
      id: "ch_order",
      amount_refunded: 5_000,
    });
    providerMocks.createReversal.mockResolvedValueOnce({
      id: "trr_drift",
      amount: 3_750,
    });
    const { db, updateSets } = createMockDatabase({
      ...baseOrder,
      paymentStatus: "refund_pending",
    });

    await expect(
      reconcileOrderRefundLifecycleFromStripe({
        db,
        refund: {
          id: "re_drift",
          status: "succeeded",
          amount: 2_500,
          charge: "ch_order",
          payment_intent: "pi_order",
          metadata: {
            orderId: baseOrder.id,
            cumulativeRefundCents: "2500",
          },
        } as never,
        reason: "Stripe refund.updated reconciliation",
      }),
    ).resolves.toEqual({
      orderId: baseOrder.id,
      state: "succeeded",
      updated: true,
    });

    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "partially_refunded",
        refundedAmount: 50,
        transferReversedAmount: 37.5,
      }),
    );
  });

  it("refuses refund lifecycle reconciliation when metadata.orderId and payment intent disagree", async () => {
    const { db, updateSets } = createMockDatabase(
      {
        ...baseOrder,
        paymentStatus: "refund_pending",
      },
      [{ id: "admin-1" }],
      null,
      {
        id: baseOrder.id,
        stripePaymentIntentId: "pi_other",
      },
    );

    await expect(
      reconcileOrderRefundLifecycleFromStripe({
        db,
        refund: {
          id: "re_mismatch",
          status: "succeeded",
          amount: 2_500,
          charge: "ch_order",
          payment_intent: "pi_order",
          metadata: {
            orderId: baseOrder.id,
            cumulativeRefundCents: "2500",
          },
        } as never,
        reason: "Stripe refund.updated reconciliation",
      }),
    ).resolves.toEqual({
      orderId: null,
      state: "ignored",
      updated: false,
    });

    expect(updateSets).toHaveLength(0);
    expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: "refund-mismatch:re_mismatch",
        details: expect.objectContaining({
          metadataOrderId: baseOrder.id,
          paymentIntentId: "pi_order",
        }),
      }),
    );
  });

  it.each([
    [
      "under_review",
      "Manual refunds are blocked while a Stripe dispute is still open.",
    ],
    [
      "resolved_buyer",
      "Manual refunds are blocked because Stripe already closed the chargeback against the platform.",
    ],
  ])(
    "blocks manual refunds when the Stripe dispute is %s",
    async (disputeStatus, expectedMessage) => {
      const { db } = createMockDatabase(
        baseOrder,
        [{ id: "admin-1" }],
        {
          id: "dp_blocked",
          status: disputeStatus,
          source: "stripe",
        },
      );

      await expect(
        processOrderRefund({
          db,
          orderId: baseOrder.id,
          amountCents: 2_500,
          reason: "blocked refund",
        }),
      ).rejects.toThrow(expectedMessage);

      expect(providerMocks.createRefund).not.toHaveBeenCalled();
      expect(providerMocks.createReversal).not.toHaveBeenCalled();
    },
  );
});

describe("seller-funded freight allocation policy", () => {
  it("derives an exact deterministic seller-funded refund allocation snapshot including tax bucket", () => {
    expect(
      calculateRefundAllocationSnapshot({
        subtotalCents: 8_000,
        buyerFeeCents: 500,
        buyerFreightChargeCents: 1_500,
        sellerFeeCents: 400,
        sellerStripeFeeCents: 100,
        sellerFreightContributionCents: 1_000,
        totalChargeCents: 10_000,
        sellerPayoutCents: 6_500,
        cumulativeRefundCents: 2_500,
      }),
    ).toEqual({
      cumulativeRefundCents: 2_500,
      buyerChargeAllocation: {
        subtotal: 2_000,
        buyerFee: 125,
        buyerFreightCharge: 375,
        taxAmount: 0,
      },
      sellerAllocation: {
        subtotalRecovery: 2_000,
        sellerFeeRelief: 100,
        sellerStripeFeeRelief: 25,
        sellerFreightRelief: 250,
        netPayoutReductionCents: 1_625,
      },
    });

    // Explicit platform-liable tax bucket is allocated across buyerChargeAllocation
    expect(
      calculateRefundAllocationSnapshot({
        subtotalCents: 8_000,
        buyerFeeCents: 500,
        buyerFreightChargeCents: 1_500,
        taxAmountCents: 1_000,
        sellerFeeCents: 400,
        sellerStripeFeeCents: 100,
        sellerFreightContributionCents: 0,
        totalChargeCents: 11_000,
        sellerPayoutCents: 7_500,
        cumulativeRefundCents: 5_500,
      }),
    ).toEqual({
      cumulativeRefundCents: 5_500,
      buyerChargeAllocation: {
        subtotal: 4_000,
        buyerFee: 250,
        buyerFreightCharge: 750,
        taxAmount: 500,
      },
      sellerAllocation: {
        subtotalRecovery: 4_000,
        sellerFeeRelief: 200,
        sellerStripeFeeRelief: 50,
        sellerFreightRelief: 0,
        netPayoutReductionCents: 3_750,
      },
    });
  });

  it("requires manual allocation for partial recovery, but not a full recovery", () => {
    expect(
      requiresManualFreightAllocation({
        sellerFreightContribution: 10,
        cumulativeRecoveryCents: 2_500,
        fullAmountCents: 10_000,
      }),
    ).toBe(true);
    expect(
      requiresManualFreightAllocation({
        sellerFreightContribution: 10,
        cumulativeRecoveryCents: 10_000,
        fullAmountCents: 10_000,
      }),
    ).toBe(false);
  });

  it.each([
    ["before payout", null, undefined],
    ["after payout", "tr_order", undefined],
    ["after orphan payout recovery", null, "tr_orphan"],
  ])(
    "blocks automatic direct partial refunds %s on seller-funded freight orders (H-3)",
    async (_label, stripeTransferId, orphanTransferId) => {
      if (orphanTransferId) {
        providerMocks.findTransfer.mockResolvedValue(
          matchingTransfer(sellerFundedOrder.id, orphanTransferId, 6_500),
        );
      }
      if (stripeTransferId) {
        providerMocks.retrieveTransfer.mockResolvedValue(
          matchingTransfer(sellerFundedOrder.id, stripeTransferId, 6_500),
        );
      }
      const { db } = createMockDatabase({
        ...sellerFundedOrder,
        stripeTransferId,
        escrowStatus: stripeTransferId ? "released" : "held",
      });

      const expectation = processOrderRefund({
        db,
        orderId: sellerFundedOrder.id,
        amountCents: 2_500,
        reason: "partial adjustment",
      });

      if (!stripeTransferId && !orphanTransferId) {
        await expect(expectation).rejects.toThrow(
          "Partial refunds are not supported before seller payout",
        );
      } else {
        await expect(expectation).rejects.toBeInstanceOf(
          ManualFreightAllocationRequiredError,
        );
      }

      expect(providerMocks.createRefund).not.toHaveBeenCalled();
      expect(providerMocks.createReversal).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["before payout", null],
    ["after payout", "tr_order"],
  ])(
    "allows a full seller-funded-freight refund %s",
    async (_label, stripeTransferId) => {
      const order = {
        ...sellerFundedOrder,
        status: "confirmed" as const,
        stripeTransferId,
        escrowStatus: stripeTransferId ? "released" : "held",
      };
      if (stripeTransferId) {
        providerMocks.retrieveTransfer.mockResolvedValue(
          matchingTransfer(order.id, stripeTransferId, 6_500),
        );
        providerMocks.createReversal.mockResolvedValue({
          id: "trr_order",
          amount: 6_500,
        });
      }
      const { db } = createMockDatabase(order);

      await expect(
        processOrderRefund({
          db,
          orderId: order.id,
          reason: "full cancellation",
        }),
      ).resolves.toEqual(
        expect.objectContaining({
          refundId: "re_order",
          amountRefunded: 100,
          transferReversalId: stripeTransferId ? "trr_order" : undefined,
          state: "succeeded",
          providerStatus: "succeeded",
        }),
      );

      expect(providerMocks.createRefund).toHaveBeenCalledTimes(1);
      expect(providerMocks.cancelShipment).toHaveBeenCalledWith(
        order.id,
        expect.anything(),
      );
      if (stripeTransferId) {
        expect(providerMocks.createReversal).toHaveBeenCalledWith(
          "tr_order",
          expect.objectContaining({ amount: 6_500 }),
          expect.objectContaining({
            idempotencyKey: `order-transfer-reversal:${order.id}:6500`,
          }),
        );
      } else {
        expect(providerMocks.findTransfer).toHaveBeenCalledTimes(1);
        expect(providerMocks.createReversal).not.toHaveBeenCalled();
      }
    },
  );

  it("escalates a seller-funded partial external refund to manual allocation instead of auto-reversing freight relief (H-3)", async () => {
    const { db, updateSets, insertedValues } =
      createMockDatabase(sellerFundedOrder);

    await expect(
      reconcileOrderRefundFromStripe({
        db,
        orderId: sellerFundedOrder.id,
        refundedAmountCents: 2_500,
        stripeRefundId: "re_external",
        reason: "Stripe refund webhook reconciliation",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        updated: true,
        manualReviewRequired: true,
        manualAllocationRequired: true,
      }),
    );

    expect(providerMocks.createReversal).not.toHaveBeenCalled();
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "reconciliation_required",
        escrowStatus: "disputed",
        refundedAmount: 25,
        sellerPayout: 65,
        transferReversedAmount: 0,
      }),
    );
    expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-reconciliation:${sellerFundedOrder.id}`,
        type: "refund_failure",
        severity: "critical",
      }),
    );
    // Buyer/seller $0 refund notifications suppressed; only admin reconciliation alerts inserted
    expect(
      insertedValues.every(
        (entry) =>
          !Array.isArray(entry) ||
          entry.every(
            (n) => (n as { userId?: string }).userId === "admin-1",
          ),
      ),
    ).toBe(true);
  });

  it("persists true Stripe refundedAmount, marks reconciliation_required, and suppresses $0 emails when transfer recovery validation fails (C-1)", async () => {
    providerMocks.retrieveTransfer.mockResolvedValue(
      matchingTransfer(baseOrder.id, "tr_order", 7_500, {
        source_transaction: "ch_wrong",
      }),
    );
    const { db, updateSets, insertedValues } = createMockDatabase(baseOrder);

    await expect(
      reconcileOrderRefundFromStripe({
        db,
        orderId: baseOrder.id,
        refundedAmountCents: 2_500,
        stripeRefundId: "re_external",
        reason: "Stripe refund webhook reconciliation",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        updated: true,
        manualReviewRequired: true,
        manualReviewReason: expect.stringContaining(
          "Stored seller transfer does not match order",
        ),
      }),
    );
    expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-reconciliation:${baseOrder.id}`,
        type: "refund_failure",
        severity: "critical",
      }),
    );

    expect(providerMocks.createReversal).not.toHaveBeenCalled();
    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "reconciliation_required",
        escrowStatus: "disputed",
        refundedAmount: 25,
        transferReversedAmount: 0,
      }),
    );
    expect(insertedValues).not.toHaveLength(0);
    // Must not send buyer/seller notifications when transfer reversal failed
    expect(
      insertedValues.every(
        (entry) =>
          !Array.isArray(entry) ||
          entry.every(
            (n) => (n as { userId?: string }).userId === "admin-1",
          ),
      ),
    ).toBe(true);
  });

  it("durably records executed transfer reversal outside rolled-back tx if stripe.refunds.create throws (C-2)", async () => {
    providerMocks.retrieveTransfer.mockResolvedValue(
      matchingTransfer(baseOrder.id, "tr_order", 7_500),
    );
    providerMocks.createReversal.mockResolvedValue({
      id: "trr_before_throw",
      amount: 7_500,
    });
    providerMocks.createRefund.mockRejectedValue(
      new Error("Stripe refunds API outage"),
    );
    const { db, updateSets } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        reason: "full refund during outage",
      }),
    ).rejects.toThrow("Stripe refunds API outage");

    expect(updateSets.at(-1)).toEqual(
      expect.objectContaining({
        paymentStatus: "reconciliation_required",
        escrowStatus: "disputed",
        stripeTransferId: "tr_order",
        stripeTransferReversalId: "trr_before_throw",
        transferReversedAmount: 75,
        sellerPayout: 0,
      }),
    );
    expect(providerMocks.openReconciliationCase).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        caseKey: `refund-failure:${baseOrder.id}`,
        type: "refund_failure",
        severity: "critical",
        externalReference: "trr_before_throw",
      }),
    );
  });

  it("persists transfer reversal fields when stripe.refunds.create returns pending (C-2)", async () => {
    providerMocks.retrieveTransfer.mockResolvedValue(
      matchingTransfer(baseOrder.id, "tr_order", 7_500),
    );
    providerMocks.createReversal.mockResolvedValue({
      id: "trr_pending_refund",
      amount: 7_500,
    });
    providerMocks.createRefund.mockResolvedValue({
      id: "re_pending_1",
      status: "pending",
      amount: 10_000,
      payment_intent: "pi_order",
    });
    const { db, updateSets } = createMockDatabase(baseOrder);

    await expect(
      processOrderRefund({
        db,
        orderId: baseOrder.id,
        reason: "async refund",
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        refundId: "re_pending_1",
        state: "refund_pending",
        transferReversalId: "trr_pending_refund",
      }),
    );

    expect(updateSets[0]).toEqual(
      expect.objectContaining({
        paymentStatus: "refund_pending",
        stripeRefundId: "re_pending_1",
        stripeTransferId: "tr_order",
        stripeTransferReversalId: "trr_pending_refund",
        transferReversedAmount: 75,
        sellerPayout: 0,
      }),
    );
  });

  it("treats a duplicate partial-refund webhook as already reconciled", async () => {
    const { db, updateSets } = createMockDatabase({
      ...sellerFundedOrder,
      paymentStatus: "partially_refunded",
      refundedAmount: 25,
    });

    await expect(
      reconcileOrderRefundFromStripe({
        db,
        orderId: sellerFundedOrder.id,
        refundedAmountCents: 2_500,
        stripeRefundId: "re_external",
      }),
    ).resolves.toEqual({ updated: false });

    expect(updateSets).toHaveLength(0);
    expect(providerMocks.retrieveTransfer).not.toHaveBeenCalled();
    expect(providerMocks.createReversal).not.toHaveBeenCalled();
  });

  it.each([
    ["before payout", null],
    ["after payout", "tr_order"],
  ])(
    "holds a partial Stripe dispute for manual allocation %s",
    async (_label, stripeTransferId) => {
      const order = {
        ...baseOrder,
        ...sellerFundedOrder,
        stripeTransferId,
        escrowStatus: stripeTransferId ? "released" : "held",
      };
      const { db, updateSets } = createMockDatabase(order);

      await expect(
        reverseOrderTransferForDispute({
          db,
          orderId: order.id,
          stripeDisputeId: "dp_partial",
          disputedAmountCents: 2_500,
        }),
      ).resolves.toEqual(
        expect.objectContaining({
          reversedAmountCents: 0,
          manualReviewRequired: true,
          manualAllocationRequired: true,
          manualReviewReason: expect.stringContaining(
            "Manual allocation is required",
          ),
        }),
      );

      expect(providerMocks.retrieveTransfer).not.toHaveBeenCalled();
      expect(providerMocks.createReversal).not.toHaveBeenCalled();
      expect(providerMocks.findTransfer).not.toHaveBeenCalled();
      expect(updateSets[0]).toEqual(
        expect.objectContaining({
          escrowStatus: "disputed",
          sellerPayout: order.sellerPayout,
          transferReversedAmount: 0,
        }),
      );
    },
  );
});

describe("calculateTargetTransferReversalCents", () => {
  it("reverses the proportional seller transfer for a partial recovery", () => {
    expect(
      calculateTargetTransferReversalCents({
        transferAmountCents: 8_000,
        totalChargeCents: 10_000,
        cumulativeRecoveryCents: 2_500,
      }),
    ).toBe(2_000);
  });

  it("reverses the full transfer once recovery reaches the charge", () => {
    expect(
      calculateTargetTransferReversalCents({
        transferAmountCents: 8_000,
        totalChargeCents: 10_000,
        cumulativeRecoveryCents: 10_000,
      }),
    ).toBe(8_000);
  });

  it("never reverses more than the original transfer", () => {
    expect(
      calculateTargetTransferReversalCents({
        transferAmountCents: 8_000,
        totalChargeCents: 10_000,
        cumulativeRecoveryCents: 15_000,
      }),
    ).toBe(8_000);
  });
});
