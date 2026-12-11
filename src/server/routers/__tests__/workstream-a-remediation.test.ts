import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/plankmarket_test";
process.env.SUPABASE_SERVICE_ROLE_KEY ??= "service-role-test";
process.env.STRIPE_SECRET_KEY ??= "sk_test_123";
process.env.STRIPE_WEBHOOK_SECRET ??= "whsec_test_123";
process.env.UPLOADTHING_TOKEN ??= "uploadthing-test";
process.env.UPSTASH_REDIS_REST_URL ??= "https://example.upstash.io";
process.env.UPSTASH_REDIS_REST_TOKEN ??= "upstash-token";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "anon-test";
process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??= "pk_test_123";
process.env.NEXT_PUBLIC_APP_URL ??= "https://plankmarket.test";

const mocks = vi.hoisted(() => ({
  stripeAccountsRetrieve: vi.fn(),
  stripeAccountSessionsCreate: vi.fn(),
  stripePaymentIntentsRetrieve: vi.fn(),
  stripePaymentIntentsCreate: vi.fn(),
  stripeCustomersCreate: vi.fn(),
  stripeCheckoutSessionsCreate: vi.fn(),
  cancelUncapturedOrderPayment: vi.fn(),
  releaseReservedInventory: vi.fn(),
  inngestSend: vi.fn(),
  redisGet: vi.fn(),
  redisIncr: vi.fn(),
  redisExpire: vi.fn(),
  processOrderRefund: vi.fn(),
  openReconciliationCase: vi.fn(),
  findCheckoutReplay: vi.fn(async () => undefined),
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    async limit() {
      return { success: true };
    }
  },
}));

vi.mock("@/lib/redis/client", () => ({
  getRedisClient: () => ({
    get: mocks.redisGet,
    incr: mocks.redisIncr,
    expire: mocks.redisExpire,
  }),
  redis: {
    get: mocks.redisGet,
    incr: mocks.redisIncr,
    expire: mocks.redisExpire,
  },
}));

vi.mock("@/lib/stripe", () => ({
  stripe: {
    accounts: {
      retrieve: mocks.stripeAccountsRetrieve,
    },
    accountSessions: {
      create: mocks.stripeAccountSessionsCreate,
    },
    paymentIntents: {
      retrieve: mocks.stripePaymentIntentsRetrieve,
      create: mocks.stripePaymentIntentsCreate,
    },
    customers: {
      create: mocks.stripeCustomersCreate,
      del: vi.fn(async () => ({})),
    },
    checkout: {
      sessions: {
        create: mocks.stripeCheckoutSessionsCreate,
      },
    },
  },
}));

vi.mock("@/server/services/payment-intent-cancellation", () => ({
  cancelUncapturedOrderPayment: mocks.cancelUncapturedOrderPayment,
}));

vi.mock("@/server/services/inventory-reservation", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/services/inventory-reservation")
  >()),
  releaseReservedInventory: mocks.releaseReservedInventory,
}));

vi.mock("@/lib/inngest/client", () => ({
  inngest: { send: mocks.inngestSend },
}));

vi.mock("@/server/services/content-moderation", () => ({
  checkViolationStatus: vi.fn(),
}));

vi.mock("@/server/services/refund", () => ({
  processOrderRefund: mocks.processOrderRefund,
}));

vi.mock("@/server/services/reconciliation-cases", () => ({
  openReconciliationCase: mocks.openReconciliationCase,
  resolveReconciliationCaseByKey: vi.fn(async () => ({})),
}));

vi.mock("@/server/services/checkout-idempotency", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/services/checkout-idempotency")
  >()),
  findCheckoutReplay: mocks.findCheckoutReplay,
}));

vi.mock("@/server/services/shipping-workflow", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/services/shipping-workflow")
  >()),
  requireShippingBookingSnapshotForOrder: vi.fn(),
}));

const { createCallerFactory, createTRPCRouter } = await import("@/server/trpc");
const { paymentRouter } = await import("@/server/routers/payment");
const { orderRouter } = await import("@/server/routers/order");
const { disputeRouter, evaluateBuyerClaimEligibility } = await import(
  "@/server/routers/dispute"
);
const { offerRouter } = await import("@/server/routers/offer");
const { promotionRouter, exceedsPromotionCategoryCap } = await import(
  "@/server/routers/promotion"
);
const { subscriptionRouter, getStripeProPriceId } = await import(
  "@/server/routers/subscription"
);

const router = createTRPCRouter({
  payment: paymentRouter,
  order: orderRouter,
  dispute: disputeRouter,
  offer: offerRouter,
  promotion: promotionRouter,
  subscription: subscriptionRouter,
});
const createCaller = createCallerFactory(router);

const BUYER_ID = "11111111-1111-4111-8111-111111111111";
const SELLER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "99999999-9999-4999-8999-999999999999";
const LISTING_ID = "33333333-3333-4333-8333-333333333333";
const ORDER_ID = "44444444-4444-4444-8444-444444444444";
const OFFER_ID = "55555555-5555-4555-8555-555555555555";
const DISPUTE_ID = "66666666-6666-4666-8666-666666666666";

function callerCtx(
  db: unknown,
  userOverrides: Record<string, unknown> = {},
) {
  return {
    db,
    authUser: { id: "auth-user-1" },
    user: {
      id: BUYER_ID,
      email: "user@example.test",
      role: "buyer",
      active: true,
      verificationStatus: "verified",
      businessName: "Test Co",
      name: "Test User",
      businessState: "CO",
      stripeAccountId: "acct_seller_1",
      stripeOnboardingComplete: true,
      stripeCustomerId: "cus_123",
      proStatus: "free",
      proExpiresAt: null,
      ...userOverrides,
    },
    supabase: {},
    getAuthAssurance: async () => ({
      currentLevel: "aal2",
      nextLevel: "aal2",
      recentVerificationSatisfied: true,
    }),
    clientIp: "127.0.0.1",
  } as Parameters<typeof createCaller>[0];
}

describe("Workstream A remediation regressions", () => {
  const originalMonthlyPrice = process.env.STRIPE_PRO_MONTHLY_PRICE_ID;
  const originalAnnualPrice = process.env.STRIPE_PRO_ANNUAL_PRICE_ID;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redisGet.mockResolvedValue(null);
    mocks.redisIncr.mockResolvedValue(1);
    mocks.redisExpire.mockResolvedValue(1);
    mocks.cancelUncapturedOrderPayment.mockResolvedValue({ cancelled: true });
    mocks.releaseReservedInventory.mockResolvedValue({
      released: true,
      reason: "test",
    });
  });

  afterEach(() => {
    if (originalMonthlyPrice === undefined) {
      delete process.env.STRIPE_PRO_MONTHLY_PRICE_ID;
    } else {
      process.env.STRIPE_PRO_MONTHLY_PRICE_ID = originalMonthlyPrice;
    }
    if (originalAnnualPrice === undefined) {
      delete process.env.STRIPE_PRO_ANNUAL_PRICE_ID;
    } else {
      process.env.STRIPE_PRO_ANNUAL_PRICE_ID = originalAnnualPrice;
    }
  });

  describe("payment router (H-2, C-5, M-6)", () => {
    it("blocks createPaymentIntent when paymentStatus is processing, refund_pending, or reconciliation_required", async () => {
      for (const paymentStatus of [
        "processing",
        "refund_pending",
        "reconciliation_required",
      ]) {
        const tx = {
          select: vi.fn(() => ({
            from: vi.fn(() => ({
              innerJoin: vi.fn(() => ({
                where: vi.fn(() => ({
                  for: vi.fn().mockResolvedValue([
                    {
                      id: ORDER_ID,
                      orderNumber: "PM-1",
                      buyerId: BUYER_ID,
                      sellerId: SELLER_ID,
                      totalPrice: 1000,
                      listingId: LISTING_ID,
                      quantitySqFt: 500,
                      status: "pending",
                      paymentStatus,
                      escrowStatus: "held",
                      inventoryReleasedAt: null,
                      stripePaymentIntentId: "pi_1",
                      paymentIntentClaimToken: null,
                      paymentIntentClaimedAt: null,
                      sellerStripeAccountId: "acct_seller_1",
                      sellerStripeOnboardingComplete: true,
                      sellerActive: true,
                      sellerVerificationStatus: "verified",
                    },
                  ]),
                })),
              })),
            })),
          })),
        };
        const db = {
          transaction: vi.fn(
            async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
          ),
        };
        const caller = createCaller(callerCtx(db));
        await expect(
          caller.payment.createPaymentIntent({ orderId: ORDER_ID }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
      }
      expect(mocks.stripePaymentIntentsCreate).not.toHaveBeenCalled();
    });

    it("releases claim without mutating orders.status when existing PaymentIntent already succeeded (H-2)", async () => {
      const updateSets: Array<Record<string, unknown>> = [];
      const orderRow = {
        id: ORDER_ID,
        orderNumber: "PM-1",
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        totalPrice: 1000,
        listingId: LISTING_ID,
        quantitySqFt: 500,
        status: "pending",
        paymentStatus: "pending",
        escrowStatus: "held",
        inventoryReleasedAt: null,
        stripePaymentIntentId: "pi_already_succeeded",
        paymentIntentClaimToken: null,
        paymentIntentClaimedAt: null,
        selectedQuoteId: "12345",
        selectedCarrier: "ABF",
        carrierRate: 200,
        shippingPrice: 250,
        shippingZip: "80202",
        quoteExpiresAt: new Date("2099-01-01T00:00:00.000Z"),
        shippingBookingSnapshot: {
          version: 1,
          quoteId: 12345,
          listingId: LISTING_ID,
          buyerId: BUYER_ID,
          quantitySqFt: 500,
          destinationZip: "80202",
          carrierRate: 200,
          shippingPrice: 250,
          carrierName: "ABF",
          quoteExpiresAt: "2099-01-01T00:00:00.000Z",
          pickupDate: "2099-01-02",
          freightClass: "70",
          pallets: 2,
          palletWeight: 1000,
          palletLength: 48,
          palletWidth: 40,
          palletHeight: 48,
          origin: {
            companyName: "Seller Warehouse",
            contactName: "Seller",
            phone: "5551234567",
            addressLine1: "100 Main St",
            city: "Phoenix",
            state: "AZ",
            postalCode: "85001",
          },
        },
        taxStatus: "disabled",
        taxLiability: "none",
        taxAmount: 0,
        stripeTaxCalculationId: null,
        taxCalculationEvidence: null,
        sellerStripeAccountId: "acct_seller_1",
        sellerStripeOnboardingComplete: true,
        sellerActive: true,
        sellerVerificationStatus: "verified",
      };
      const tx = {
        select: vi.fn(() => ({
          from: vi.fn(() => ({
            innerJoin: vi.fn(() => ({
              where: vi.fn(() => ({
                for: vi.fn().mockResolvedValue([orderRow]),
              })),
            })),
          })),
        })),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            updateSets.push(vals);
            return {
              where: vi.fn(() => ({
                returning: vi.fn().mockResolvedValue([{ id: ORDER_ID }]),
              })),
            };
          }),
        })),
      };
      const db = {
        transaction: vi.fn(
          async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
        ),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            updateSets.push(vals);
            return {
              where: vi.fn().mockResolvedValue([]),
            };
          }),
        })),
      };
      mocks.stripeAccountsRetrieve.mockResolvedValue({
        payouts_enabled: true,
        capabilities: { transfers: "active" },
      });
      mocks.stripePaymentIntentsRetrieve
        .mockResolvedValueOnce({
          id: "pi_already_succeeded",
          status: "succeeded",
          amount: 100_000,
          currency: "usd",
          client_secret: "pi_secret",
          metadata: { orderId: ORDER_ID },
        })
        .mockResolvedValueOnce({
          id: "pi_already_succeeded",
          status: "succeeded",
          latest_charge: { refunded: false, amount_refunded: 0 },
        });

      const caller = createCaller(callerCtx(db));
      const res = await caller.payment.createPaymentIntent({
        orderId: ORDER_ID,
      });

      expect(res).toEqual({
        clientSecret: "pi_secret",
        paymentIntentId: "pi_already_succeeded",
        alreadyPaid: true,
      });
      // Must NOT directly confirm order without webhook settlement
      expect(
        updateSets.some((u) => u.status === "confirmed"),
      ).toBe(false);
      // Must release preparation claim token
      expect(updateSets.at(-1)).toEqual(
        expect.objectContaining({
          paymentIntentClaimToken: null,
          paymentIntentClaimedAt: null,
        }),
      );
      expect(mocks.inngestSend).not.toHaveBeenCalled();
    });

    it("disables instant_payouts in createAccountSession (C-5)", async () => {
      mocks.stripeAccountSessionsCreate.mockResolvedValue({
        client_secret: "accs_secret_1",
      });
      const caller = createCaller(
        callerCtx({}, { id: SELLER_ID, role: "seller" }),
      );

      await caller.payment.createAccountSession();

      expect(mocks.stripeAccountSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          components: expect.objectContaining({
            payouts: expect.objectContaining({
              features: expect.objectContaining({
                instant_payouts: false,
                standard_payouts: true,
              }),
            }),
          }),
        }),
      );
    });
  });

  describe("order router (H-8, M-2, M-9)", () => {
    it("returns an allowlisted DTO without buyer PII or freight margins from order.updateStatus", async () => {
      const initialOrder = {
        id: ORDER_ID,
        status: "pending",
        escrowStatus: "held",
        paymentStatus: "pending",
        selectedQuoteId: null,
        stripePaymentIntentId: null,
        totalPrice: 5_000,
      };
      const returnedDto = {
        id: ORDER_ID,
        orderNumber: "PM-TEST",
        status: "cancelled",
        updatedAt: new Date(),
        confirmedAt: null,
        shippedAt: null,
        deliveredAt: null,
        cancelledAt: new Date(),
        trackingNumber: null,
        carrier: null,
        estimatedTransitDays: null,
      };
      let returningProjection: Record<string, unknown> | undefined;
      let updateValues: Record<string, unknown> | undefined;
      const tx = {
        select: vi.fn(() => ({
          from: vi.fn(() => ({
            where: vi.fn(() => ({
              for: vi.fn().mockResolvedValue([initialOrder]),
            })),
          })),
        })),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            updateValues = vals;
            return {
              where: vi.fn(() => ({
                returning: vi.fn((proj?: Record<string, unknown>) => {
                  returningProjection = proj;
                  return Promise.resolve([returnedDto]);
                }),
              })),
            };
          }),
        })),
      };
      const db = {
        query: {
          orders: { findFirst: vi.fn().mockResolvedValue(initialOrder) },
        },
        transaction: vi.fn(
          async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
        ),
      };

      const caller = createCaller(
        callerCtx(db, { id: SELLER_ID, role: "seller" }),
      );
      const res = await caller.order.updateStatus({
        orderId: ORDER_ID,
        status: "cancelled",
        notes: "Seller note",
      });

      expect(returningProjection).toBeDefined();
      expect(returningProjection).not.toHaveProperty("shippingName");
      expect(returningProjection).not.toHaveProperty("shippingAddress");
      expect(returningProjection).not.toHaveProperty("shippingPhone");
      expect(returningProjection).not.toHaveProperty("carrierRate");
      expect(returningProjection).not.toHaveProperty("shippingMargin");
      expect(returningProjection).not.toHaveProperty("notes");
      expect(res).toEqual(returnedDto);
      // Notes uses SQL concat_ws expression rather than raw overwrite string
      expect(typeof updateValues?.notes).toBe("object");
    });

    it("commits expired offer status instead of rolling it back in order.createFromOffer (M-2)", async () => {
      let committedOfferUpdate = false;
      let selectIdx = 0;
      const tx = {
        execute: vi.fn(),
        select: vi.fn(() => {
          selectIdx += 1;
          if (selectIdx === 1) {
            return {
              from: () => ({
                where: vi.fn().mockResolvedValue([{ count: 0 }]),
              }),
            };
          }
          return {
            from: () => ({
              where: () => ({
                for: vi.fn().mockResolvedValue([
                  {
                    id: OFFER_ID,
                    buyerId: BUYER_ID,
                    sellerId: SELLER_ID,
                    listingId: LISTING_ID,
                    status: "accepted",
                    orderId: null,
                    expiresAt: new Date("2020-01-01T00:00:00.000Z"),
                  },
                ]),
              }),
            }),
          };
        }),
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            if (vals.status === "expired") committedOfferUpdate = true;
            return { where: vi.fn().mockResolvedValue([]) };
          }),
        })),
      };
      let transactionCommitted = false;
      const db = {
        transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => {
          const out = await cb(tx);
          transactionCommitted = true;
          return out;
        }),
      };

      const caller = createCaller(callerCtx(db));
      await expect(
        caller.order.createFromOffer({
          requestId: "11111111-1111-4111-8111-111111111119",
          offerId: OFFER_ID,
          shippingName: "Buyer",
          shippingAddress: "123 Main",
          shippingCity: "Denver",
          shippingState: "CO",
          shippingZip: "80202",
          selectedQuoteToken: "tok_1",
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: expect.stringContaining("This offer has expired"),
      });

      expect(committedOfferUpdate).toBe(true);
      expect(transactionCommitted).toBe(true);
    });
  });

  describe("dispute router (M-10)", () => {
    it("allows a non-delivery buyer claim when shipped > 14 days without delivery", () => {
      const now = new Date("2026-08-20T12:00:00.000Z");
      const eligible = evaluateBuyerClaimEligibility({
        orderStatus: "shipped",
        paymentStatus: "succeeded",
        deliveryOccurredAt: null,
        shippedAt: new Date("2026-08-01T12:00:00.000Z"),
        now,
      });
      expect(eligible).toMatchObject({
        eligible: true,
        code: "non_delivery_eligible",
      });

      const tooSoon = evaluateBuyerClaimEligibility({
        orderStatus: "shipped",
        paymentStatus: "succeeded",
        deliveryOccurredAt: null,
        shippedAt: new Date("2026-08-15T12:00:00.000Z"),
        now,
      });
      expect(tooSoon).toMatchObject({
        eligible: false,
        code: "not_delivered",
      });
    });

    it("moves an open dispute to under_review (not resolved_buyer) when refund is refund_pending", async () => {
      const disputeUpdates: Array<Record<string, unknown>> = [];
      mocks.processOrderRefund.mockResolvedValue({
        refundId: "re_pending",
        amountRefunded: 100,
        state: "refund_pending",
        providerStatus: "pending",
      });
      const db = {
        query: {
          disputes: {
            findFirst: vi.fn().mockResolvedValue({
              id: DISPUTE_ID,
              orderId: ORDER_ID,
              status: "open",
              order: {
                id: ORDER_ID,
                orderNumber: "PM-1",
                totalPrice: 100,
                refundedAmount: 0,
                paymentStatus: "succeeded",
                stripePaymentIntentId: "pi_1",
              },
            }),
          },
          reconciliationCases: {
            findFirst: vi.fn().mockResolvedValue(null),
          },
        },
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            disputeUpdates.push(vals);
            return { where: vi.fn().mockResolvedValue([]) };
          }),
        })),
        transaction: vi.fn(),
      };
      const caller = createCaller(
        callerCtx(db, { id: ADMIN_ID, role: "admin" }),
      );

      await expect(
        caller.dispute.resolve({
          disputeId: DISPUTE_ID,
          outcome: "resolved_buyer",
          resolution: "Approved full refund pending Stripe settlement.",
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      expect(disputeUpdates).toContainEqual(
        expect.objectContaining({ status: "under_review" }),
      );
      expect(db.transaction).not.toHaveBeenCalled();
    });
  });

  describe("offer router (H-1, M-2, M-5)", () => {
    it("blocks unverified buyers from creating offers", async () => {
      const caller = createCaller(
        callerCtx({}, { verificationStatus: "pending" }),
      );
      await expect(
        caller.offer.createOffer({
          listingId: LISTING_ID,
          offerPricePerSqFt: 2.5,
          quantitySqFt: 400,
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("rate-limits below-floor offer probes after 3 rejections", async () => {
      mocks.redisGet.mockResolvedValue("3");
      const db = {
        query: {
          listings: {
            findFirst: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              sellerId: SELLER_ID,
              status: "active",
              title: "Oak",
              allowOffers: true,
              fullLotOnly: false,
              totalSqFt: 1_000,
              moq: null,
              moqUnit: "sqft",
              sqFtPerBox: 20,
              boxesPerPallet: 30,
              floorPrice: 2.2,
              territoryMode: "unrestricted",
              allowedDestinationStates: [],
              confirmationDueAt: new Date("2099-01-01T00:00:00.000Z"),
              lastConfirmedAt: new Date("2099-01-01T00:00:00.000Z"),
              expiresAt: new Date("2099-01-01T00:00:00.000Z"),
              seller: {
                id: SELLER_ID,
                active: true,
                verificationStatus: "verified",
                stripeAccountId: "acct_seller_1",
                stripeOnboardingComplete: true,
              },
            }),
          },
        },
      };
      const caller = createCaller(callerCtx(db));
      await expect(
        caller.offer.createOffer({
          listingId: LISTING_ID,
          offerPricePerSqFt: 2.5,
          quantitySqFt: 400,
        }),
      ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    });

    it("recomputes offers.totalPrice and enforces floorPrice in counterOffer", async () => {
      const offerUpdates: Array<Record<string, unknown>> = [];
      const baseOffer = {
        id: OFFER_ID,
        listingId: LISTING_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        offerPricePerSqFt: 2.5,
        counterPricePerSqFt: null,
        quantitySqFt: 400,
        totalPrice: 1000,
        currentRound: 1,
        lastActorId: SELLER_ID,
        status: "countered",
        expiresAt: new Date("2099-01-01T00:00:00.000Z"),
        listing: {
          id: LISTING_ID,
          title: "Oak",
          status: "active",
          totalSqFt: 1000,
          floorPrice: 2.3,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
        },
        buyer: { id: BUYER_ID },
        seller: { id: SELLER_ID },
      };
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn((vals: Record<string, unknown>) => {
            offerUpdates.push(vals);
            return {
              where: vi.fn(() => ({
                returning: vi.fn().mockResolvedValue([{ ...baseOffer, ...vals }]),
              })),
            };
          }),
        })),
        insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
      };
      const db = {
        query: {
          offers: { findFirst: vi.fn().mockResolvedValue(baseOffer) },
          notifications: { findFirst: vi.fn().mockResolvedValue(null) },
        },
        transaction: vi.fn(
          async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx),
        ),
        insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
      };
      const caller = createCaller(callerCtx(db));

      await expect(
        caller.offer.counterOffer({
          offerId: OFFER_ID,
          pricePerSqFt: 2.0,
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Offer does not meet the seller's minimum.",
      });

      await caller.offer.counterOffer({
        offerId: OFFER_ID,
        pricePerSqFt: 2.75,
      });
      expect(offerUpdates[0]).toEqual(
        expect.objectContaining({
          counterPricePerSqFt: 2.75,
          totalPrice: 1100,
        }),
      );
    });
  });

  describe("promotion router & category cap", () => {
    it("blocks promotion.purchase server-side when FEATURES.PROMOTIONS_ENABLED is false", async () => {
      const caller = createCaller(
        callerCtx({}, { id: SELLER_ID, role: "seller" }),
      );
      await expect(
        caller.promotion.purchase({
          listingId: LISTING_ID,
          tier: "spotlight",
          durationDays: 7,
        }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        message: "Listing promotions are not currently enabled.",
      });
    });

    it("allows Seller B to buy slot #2 while enforcing the 30% category concentration cap", () => {
      // Slot #1
      expect(exceedsPromotionCategoryCap(0, 0)).toBe(false);
      // Slot #2: Seller B (sellerCount=0) allowed, Seller A (sellerCount=1) capped
      expect(exceedsPromotionCategoryCap(0, 1)).toBe(false);
      expect(exceedsPromotionCategoryCap(1, 1)).toBe(true);
      // Slot #3: Seller C (sellerCount=0) allowed, Seller A/B capped
      expect(exceedsPromotionCategoryCap(0, 2)).toBe(false);
      expect(exceedsPromotionCategoryCap(1, 2)).toBe(true);
      // Slot #4+ uses strict 30% ratio: (0+1)/(3+1) = 0.25 <= 0.30, (1+1)/(3+1) = 0.50 > 0.30
      expect(exceedsPromotionCategoryCap(0, 3)).toBe(false);
      expect(exceedsPromotionCategoryCap(1, 3)).toBe(true);
      expect(exceedsPromotionCategoryCap(1, 6)).toBe(false);
      expect(exceedsPromotionCategoryCap(2, 6)).toBe(true);
    });
  });

  describe("subscription router", () => {
    it("reads Pro Price IDs from environment variables with dev defaults", () => {
      process.env.STRIPE_PRO_MONTHLY_PRICE_ID = "price_live_monthly_env";
      process.env.STRIPE_PRO_ANNUAL_PRICE_ID = "price_live_annual_env";
      expect(getStripeProPriceId("monthly")).toBe("price_live_monthly_env");
      expect(getStripeProPriceId("annual")).toBe("price_live_annual_env");
    });

    it("blocks duplicate checkout for trialing, past_due, and cancelled-in-grace users", async () => {
      const future = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      for (const userState of [
        { proStatus: "active", proExpiresAt: null },
        { proStatus: "trialing", proExpiresAt: null },
        { proStatus: "past_due", proExpiresAt: future },
        { proStatus: "cancelled", proExpiresAt: future },
      ]) {
        const caller = createCaller(callerCtx({}, userState));
        await expect(
          caller.subscription.createCheckout({ interval: "monthly" }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      }
      expect(mocks.stripeCheckoutSessionsCreate).not.toHaveBeenCalled();
    });

    it("passes deterministic idempotency key to Stripe checkout session creation", async () => {
      mocks.stripeCheckoutSessionsCreate.mockResolvedValue({
        url: "https://checkout.stripe.test/session_1",
      });
      const caller = createCaller(callerCtx({}));

      const res = await caller.subscription.createCheckout({
        interval: "annual",
      });
      expect(res.url).toBe("https://checkout.stripe.test/session_1");
      expect(mocks.stripeCheckoutSessionsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "subscription",
          customer: "cus_123",
        }),
        expect.objectContaining({
          idempotencyKey: expect.stringMatching(
            new RegExp(`^pro-checkout:${BUYER_ID}:annual:\\d+$`),
          ),
        }),
      );
    });
  });
});
