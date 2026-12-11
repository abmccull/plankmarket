import { beforeEach, describe, expect, it, vi } from "vitest";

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

const redisDel = vi.fn().mockResolvedValue(1);
const redisDecr = vi.fn().mockResolvedValue(0);

vi.mock("@/lib/redis/client", () => ({
  getRedisClient: () => ({
    del: redisDel,
    decr: redisDecr,
  }),
  redis: {
    del: redisDel,
    decr: redisDecr,
  },
}));

vi.mock("@/server/services/content-moderation", () => ({
  checkViolationStatus: vi.fn(),
}));

const appendAuditEvent = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/services/audit-ledger", () => ({
  appendAuditEvent,
}));

const releaseReservedInventory = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/services/inventory-reservation", () => ({
  releaseReservedInventory,
}));

const cancelUncapturedOrderPayment = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/services/payment-intent-cancellation", () => ({
  cancelUncapturedOrderPayment,
}));

const cancelPriority1ShipmentForOrder = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/services/shipment-cancellation", () => ({
  cancelPriority1ShipmentForOrder,
}));

const processOrderRefund = vi.fn().mockResolvedValue({
  refundId: "re_test_123",
  amountRefunded: 100,
  state: "succeeded",
  providerStatus: "succeeded",
});
vi.mock("@/server/services/refund", () => ({
  processOrderRefund,
}));

const sendVerificationApprovedEmail = vi.fn().mockResolvedValue(undefined);
const sendVerificationRejectedEmail = vi.fn().mockResolvedValue(undefined);
const sendRefundEmail = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/email/send", () => ({
  sendVerificationApprovedEmail,
  sendVerificationRejectedEmail,
  sendRefundEmail,
}));

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/inngest/client", () => ({
  inngest: {
    send: inngestSend,
  },
}));

const getUserById = vi.fn().mockResolvedValue({
  data: { user: { app_metadata: { role: "buyer" } } },
  error: null,
});
const updateUserById = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn().mockResolvedValue({
    auth: {
      admin: {
        getUserById,
        updateUserById,
      },
    },
  }),
}));

const { createCallerFactory, createTRPCRouter } = await import("@/server/trpc");
const { adminRouter } = await import("@/server/routers/admin");

const router = createTRPCRouter({
  admin: adminRouter,
});
const createCaller = createCallerFactory(router);

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_ADMIN_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SELLER_ID = "11111111-1111-4111-8111-111111111111";
const BUYER_ID = "22222222-2222-4222-8222-222222222222";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";
const LISTING_ID = "44444444-4444-4444-8444-444444444444";
const VIOLATION_ID = "55555555-5555-4555-8555-555555555555";

function createAdminContext(
  db: unknown,
  overrides: Record<string, unknown> = {},
) {
  return {
    db,
    authUser: { id: "auth-admin-1" },
    user: {
      id: ADMIN_ID,
      role: "admin" as const,
      active: true,
      verificationStatus: "verified",
      businessName: "PlankMarket Ops",
      name: "Admin User",
      proStatus: "active",
      proExpiresAt: null,
    },
    supabase: {},
    clientIp: "127.0.0.1",
    getAuthAssurance: vi.fn().mockResolvedValue({
      currentLevel: "aal2",
      nextLevel: "aal2",
      lastFactorVerificationAt: new Date().toISOString(),
      recentVerificationSatisfied: true,
    }),
    ...overrides,
  } as unknown as Parameters<typeof createCaller>[0];
}

function makeChainableSelect<T>(rows: T[]) {
  const calls = {
    whereArgs: [] as unknown[],
    forArgs: [] as unknown[],
  };
  const builder = {
    from: vi.fn(),
    innerJoin: vi.fn(),
    leftJoin: vi.fn(),
    where: vi.fn((arg: unknown) => {
      calls.whereArgs.push(arg);
      return builder;
    }),
    groupBy: vi.fn(),
    orderBy: vi.fn(),
    limit: vi.fn(),
    for: vi.fn((arg: unknown) => {
      calls.forArgs.push(arg);
      return Promise.resolve(rows);
    }),
    then: (
      resolve: (value: T[]) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve(rows).then(resolve, reject),
  };
  builder.from.mockReturnValue(builder);
  builder.innerJoin.mockReturnValue(builder);
  builder.leftJoin.mockReturnValue(builder);
  builder.groupBy.mockReturnValue(builder);
  builder.orderBy.mockReturnValue(builder);
  builder.limit.mockReturnValue(builder);
  return { builder, calls };
}

describe("adminRouter security, audit, and operational hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redisDel.mockResolvedValue(1);
    redisDecr.mockResolvedValue(0);
    getUserById.mockResolvedValue({
      data: { user: { app_metadata: { role: "buyer" } } },
      error: null,
    });
    updateUserById.mockResolvedValue({ error: null });
  });

  describe("updateUser guards and audit logging", () => {
    it("blocks self-demotion and self-deactivation", async () => {
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: ADMIN_ID,
              authId: "auth-admin-1",
              email: "admin@plankmarket.com",
              role: "admin",
              active: true,
            }),
          },
        },
        transaction: vi.fn(),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.updateUser({ userId: ADMIN_ID, role: "buyer" }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "You cannot demote your own administrator account.",
      });

      await expect(
        caller.admin.updateUser({ userId: ADMIN_ID, active: false }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "You cannot deactivate your own administrator account.",
      });

      expect(db.transaction).not.toHaveBeenCalled();
      expect(appendAuditEvent).not.toHaveBeenCalled();
    });

    it("blocks demoting or deactivating another administrator", async () => {
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: OTHER_ADMIN_ID,
              authId: "auth-admin-2",
              email: "admin2@plankmarket.com",
              role: "admin",
              active: true,
            }),
          },
        },
        transaction: vi.fn(),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.updateUser({ userId: OTHER_ADMIN_ID, role: "seller" }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Cannot demote an administrator account.",
      });

      await expect(
        caller.admin.updateUser({ userId: OTHER_ADMIN_ID, active: false }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Cannot deactivate an administrator account.",
      });
    });

    it("does not allow verificationStatus bypass and records an audit event on valid role update", async () => {
      const setPayloads: Array<Record<string, unknown>> = [];
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn((payload: Record<string, unknown>) => {
            setPayloads.push(payload);
            return {
              where: vi.fn(() => ({
                returning: vi.fn().mockResolvedValue([
                  {
                    id: BUYER_ID,
                    email: "buyer@example.com",
                    role: "seller",
                    active: true,
                  },
                ]),
              })),
            };
          }),
        })),
      };
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: BUYER_ID,
              authId: "auth-buyer-1",
              email: "buyer@example.com",
              role: "buyer",
              active: true,
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      // Attempt to pass verificationStatus alongside valid role update; Zod strips unknown keys
      await caller.admin.updateUser({
        userId: BUYER_ID,
        role: "seller",
        // @ts-expect-error testing runtime stripping of removed bypass field
        verificationStatus: "verified",
      });

      expect(setPayloads[0]).not.toHaveProperty("verificationStatus");
      expect(setPayloads[0]).not.toHaveProperty("verified");
      expect(setPayloads[0]).toMatchObject({ role: "seller" });
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          actorType: "admin",
          actorId: ADMIN_ID,
          action: "user.updated",
          entityType: "user",
          entityId: BUYER_ID,
        }),
      );
    });
  });

  describe("suspendUser and unsuspendUser", () => {
    it("blocks suspending self or another admin", async () => {
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: OTHER_ADMIN_ID,
              email: "admin2@plankmarket.com",
              role: "admin",
              active: true,
            }),
          },
        },
        transaction: vi.fn(),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.suspendUser({ userId: ADMIN_ID, reason: "test" }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "You cannot suspend your own account",
      });

      await expect(
        caller.admin.suspendUser({ userId: OTHER_ADMIN_ID, reason: "test" }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Cannot suspend an admin user",
      });

      expect(db.transaction).not.toHaveBeenCalled();
    });

    it("suspends a seller, pauses active inventory sources, archives active listings, and audits", async () => {
      const updateSets: Array<Record<string, unknown>> = [];
      let updateCall = 0;
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn((payload: Record<string, unknown>) => {
            updateSets.push(payload);
            const idx = updateCall++;
            return {
              where: vi.fn(() => {
                if (idx === 0) return Promise.resolve();
                return {
                  returning: vi
                    .fn()
                    .mockResolvedValue(
                      idx === 1 ? [{ id: "src-1" }] : [{ id: "lst-1" }, { id: "lst-2" }],
                    ),
                };
              }),
            };
          }),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: SELLER_ID,
              email: "seller@example.com",
              role: "seller",
              active: true,
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      const result = await caller.admin.suspendUser({
        userId: SELLER_ID,
        reason: "Repeated off-platform solicitation",
      });

      expect(result).toEqual({ success: true });
      expect(tx.update).toHaveBeenCalledTimes(3);
      expect(updateSets[0]).toMatchObject({ active: false });
      expect(updateSets[1]).toMatchObject({ status: "paused" });
      expect(updateSets[2]).toMatchObject({ status: "archived" });
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: "user.suspended",
          entityId: SELLER_ID,
          metadata: expect.objectContaining({
            pausedInventorySources: 1,
            archivedListings: 2,
          }),
        }),
      );
    });

    it("unsuspends a user, clears Redis violation-count key, and writes an audit event", async () => {
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn().mockResolvedValue(undefined),
          })),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: SELLER_ID,
              email: "seller@example.com",
              role: "seller",
              active: false,
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      const result = await caller.admin.unsuspendUser({ userId: SELLER_ID });

      expect(result).toEqual({ success: true });
      expect(redisDel).toHaveBeenCalledWith(`violation-count:${SELLER_ID}`);
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: "user.unsuspended",
          entityId: SELLER_ID,
          metadata: expect.objectContaining({
            redisViolationReset: true,
          }),
        }),
      );
    });
  });

  describe("forceCancelOrder locking and state machine", () => {
    it("blocks force-cancelling shipped or delivered orders using FOR UPDATE lock", async () => {
      const lockedShipped = makeChainableSelect([
        {
          id: ORDER_ID,
          orderNumber: "PM-1001",
          buyerId: BUYER_ID,
          sellerId: SELLER_ID,
          stripePaymentIntentId: "pi_123",
          paymentStatus: "succeeded",
          status: "shipped",
          escrowStatus: "held",
          totalPrice: 1200,
        },
      ]);
      const db = {
        transaction: vi.fn(
          async (
            callback: (tx: { select: () => typeof lockedShipped.builder }) => Promise<unknown>,
          ) => callback({ select: () => lockedShipped.builder }),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.forceCancelOrder({
          orderId: ORDER_ID,
          reason: "Buyer changed mind",
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });

      expect(lockedShipped.calls.forArgs).toEqual(["update"]);
      expect(processOrderRefund).not.toHaveBeenCalled();
      expect(releaseReservedInventory).not.toHaveBeenCalled();
    });

    it("rejects in-flight payment states (processing, refund_pending, reconciliation_required)", async () => {
      for (const paymentStatus of [
        "processing",
        "refund_pending",
        "reconciliation_required",
      ] as const) {
        const locked = makeChainableSelect([
          {
            id: ORDER_ID,
            orderNumber: "PM-1002",
            buyerId: BUYER_ID,
            sellerId: SELLER_ID,
            stripePaymentIntentId: "pi_123",
            paymentStatus,
            status: "pending",
            escrowStatus: "none",
            totalPrice: 1200,
          },
        ]);
        const db = {
          transaction: vi.fn(
            async (
              callback: (tx: { select: () => typeof locked.builder }) => Promise<unknown>,
            ) => callback({ select: () => locked.builder }),
          ),
        };
        const caller = createCaller(createAdminContext(db));

        await expect(
          caller.admin.forceCancelOrder({
            orderId: ORDER_ID,
            reason: "Stuck order",
          }),
        ).rejects.toMatchObject({
          code: "CONFLICT",
        });
      }
    });

    it("throws CONFLICT when payment settles concurrently before the CAS update", async () => {
      const firstLock = makeChainableSelect([
        {
          id: ORDER_ID,
          orderNumber: "PM-1003",
          buyerId: BUYER_ID,
          sellerId: SELLER_ID,
          stripePaymentIntentId: "pi_uncaptured",
          paymentStatus: "pending",
          status: "pending",
          escrowStatus: "none",
          totalPrice: 900,
        },
      ]);
      const secondLock = makeChainableSelect([
        {
          id: ORDER_ID,
          status: "confirmed",
          paymentStatus: "succeeded",
        },
      ]);
      let txCount = 0;
      const db = {
        transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
          txCount += 1;
          if (txCount === 1) {
            return callback({ select: () => firstLock.builder });
          }
          return callback({ select: () => secondLock.builder });
        }),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.forceCancelOrder({
          orderId: ORDER_ID,
          reason: "Stale pending checkout",
        }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
      });
      expect(releaseReservedInventory).not.toHaveBeenCalled();
      expect(appendAuditEvent).not.toHaveBeenCalled();
    });

    it("atomically cancels unpaid pending order, releases inventory in same tx, and records audit event", async () => {
      const firstLock = makeChainableSelect([
        {
          id: ORDER_ID,
          orderNumber: "PM-1004",
          buyerId: BUYER_ID,
          sellerId: SELLER_ID,
          stripePaymentIntentId: "pi_uncaptured",
          paymentStatus: "pending",
          status: "pending",
          escrowStatus: "none",
          totalPrice: 900,
        },
      ]);
      const secondLock = makeChainableSelect([
        {
          id: ORDER_ID,
          status: "pending",
          paymentStatus: "pending",
        },
      ]);
      const tx2 = {
        select: () => secondLock.builder,
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn(() => ({
              returning: vi.fn().mockResolvedValue([{ id: ORDER_ID }]),
            })),
          })),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };
      let txCount = 0;
      const db = {
        transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
          txCount += 1;
          if (txCount === 1) {
            return callback({ select: () => firstLock.builder });
          }
          return callback(tx2);
        }),
      };
      const caller = createCaller(createAdminContext(db));

      const result = await caller.admin.forceCancelOrder({
        orderId: ORDER_ID,
        reason: "Abandoned unpaid order",
      });

      expect(result).toEqual({
        success: true,
        refundState: null,
        providerStatus: null,
      });
      expect(cancelUncapturedOrderPayment).toHaveBeenCalledOnce();
      expect(cancelPriority1ShipmentForOrder).toHaveBeenCalledWith(ORDER_ID);
      expect(releaseReservedInventory).toHaveBeenCalledWith({
        db: tx2,
        orderId: ORDER_ID,
        reason: "admin_force_cancelled_before_shipment",
      });
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx2,
        expect.objectContaining({
          action: "order.force_cancelled",
          entityType: "order",
          entityId: ORDER_ID,
        }),
      );
    });
  });

  describe("reviewContentViolation Redis reset", () => {
    it("decrements and deletes Redis violation counter when marked as false positive and logs audit event", async () => {
      redisDecr.mockResolvedValue(0);
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn(() => ({
              returning: vi.fn().mockResolvedValue([
                {
                  id: VIOLATION_ID,
                  userId: SELLER_ID,
                  reviewed: true,
                  falsePositive: true,
                },
              ]),
            })),
          })),
        })),
      };
      const db = {
        query: {
          contentViolations: {
            findFirst: vi.fn().mockResolvedValue({
              id: VIOLATION_ID,
              userId: SELLER_ID,
              contentType: "message",
              reviewed: false,
              falsePositive: false,
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      await caller.admin.reviewContentViolation({
        violationId: VIOLATION_ID,
        falsePositive: true,
        adminNotes: "False positive on ZIP code",
      });

      expect(redisDecr).toHaveBeenCalledWith(`violation-count:${SELLER_ID}`);
      expect(redisDel).toHaveBeenCalledWith(`violation-count:${SELLER_ID}`);
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: "moderation.violation_reviewed",
          entityId: VIOLATION_ID,
          metadata: expect.objectContaining({
            falsePositive: true,
            redisCounterAdjusted: true,
          }),
        }),
      );
    });

    it("does not decrement Redis counter when confirming a real violation", async () => {
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn(() => ({
              returning: vi.fn().mockResolvedValue([
                {
                  id: VIOLATION_ID,
                  userId: SELLER_ID,
                  reviewed: true,
                  falsePositive: false,
                },
              ]),
            })),
          })),
        })),
      };
      const db = {
        query: {
          contentViolations: {
            findFirst: vi.fn().mockResolvedValue({
              id: VIOLATION_ID,
              userId: SELLER_ID,
              contentType: "message",
              reviewed: false,
              falsePositive: false,
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      await caller.admin.reviewContentViolation({
        violationId: VIOLATION_ID,
        falsePositive: false,
      });

      expect(redisDecr).not.toHaveBeenCalled();
      expect(redisDel).not.toHaveBeenCalled();
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: "moderation.violation_reviewed",
          metadata: expect.objectContaining({
            falsePositive: false,
            redisCounterAdjusted: false,
          }),
        }),
      );
    });
  });

  describe("updateVerification idempotency and unflagListing seller checks", () => {
    it("includes userId in verification email idempotency key when submissionId is null", async () => {
      const tx = {
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn(() => ({
              returning: vi.fn().mockResolvedValue([
                {
                  id: SELLER_ID,
                  email: "seller@example.com",
                  name: "Seller Co",
                  role: "seller",
                  verificationStatus: "verified",
                },
              ]),
            })),
          })),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };
      const db = {
        query: {
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: SELLER_ID,
              email: "seller@example.com",
              name: "Seller Co",
              businessName: "Seller Flooring",
              role: "seller",
              verificationStatus: "pending",
            }),
          },
        },
        transaction: vi.fn(
          async (callback: (executor: typeof tx) => Promise<unknown>) =>
            callback(tx),
        ),
      };
      const caller = createCaller(createAdminContext(db));

      await caller.admin.updateVerification({
        userId: SELLER_ID,
        submissionId: null,
        status: "verified",
      });

      expect(sendVerificationApprovedEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: `verification-approved-${SELLER_ID}-legacy`,
        }),
      );
      expect(appendAuditEvent).toHaveBeenCalledWith(
        tx,
        expect.objectContaining({
          action: "verification.approved",
          entityId: SELLER_ID,
        }),
      );
    });

    it("refuses to unflag a listing when the owning seller is suspended or unverified", async () => {
      const db = {
        query: {
          listings: {
            findFirst: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              sellerId: SELLER_ID,
              title: "Oak Lot",
              status: "archived",
            }),
          },
          users: {
            findFirst: vi.fn().mockResolvedValue({
              id: SELLER_ID,
              active: false,
              verificationStatus: "verified",
            }),
          },
        },
        transaction: vi.fn(),
      };
      const caller = createCaller(createAdminContext(db));

      await expect(
        caller.admin.unflagListing({ listingId: LISTING_ID }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
      expect(db.transaction).not.toHaveBeenCalled();
    });
  });

  describe("getFinanceStats realized order filtering & getAuditEvents", () => {
    it("applies realizedOrderWhere filter to topSellers, summary, and monthlyTrend queries", async () => {
      const byStatus = makeChainableSelect([
        { status: "delivered", count: 2, gmv: 2000 },
        { status: "cancelled", count: 5, gmv: 9000 },
      ]);
      const escrowBreakdown = makeChainableSelect([
        { escrowStatus: "released", count: 2, total: 2200 },
      ]);
      const topSellers = makeChainableSelect([
        {
          sellerId: SELLER_ID,
          sellerName: "Seller",
          businessName: "Seller Flooring",
          gmv: 2000,
          orderCount: 2,
        },
      ]);
      const summary = makeChainableSelect([
        {
          totalGmv: 2000,
          totalBuyerFees: 100,
          totalSellerFees: 100,
          totalSellerStripeFees: 60,
          totalPlatformStripeFees: 0,
          platformRevenue: 220,
          totalShippingMargin: 20,
          totalPayouts: 1840,
          totalFreightBooked: 200,
          totalBuyerFreightCharges: 200,
          totalSellerFreightContributions: 0,
          avgOrderValue: 1150,
          orderCount: 2,
        },
      ]);
      const monthlyTrend = makeChainableSelect([
        {
          month: "2026-11",
          orderCount: 2,
          gmv: 2000,
          buyerFees: 100,
          sellerFees: 100,
          sellerStripeFees: 60,
          platformStripeFees: 0,
        },
      ]);

      const queue = [
        byStatus.builder,
        escrowBreakdown.builder,
        topSellers.builder,
        summary.builder,
        monthlyTrend.builder,
      ];
      const db = {
        select: vi.fn(() => {
          const next = queue.shift();
          if (!next) throw new Error("Unexpected select call");
          return next;
        }),
        query: {
          orders: {
            findMany: vi.fn().mockResolvedValue([]),
          },
        },
      };
      const caller = createCaller(createAdminContext(db));

      const result = await caller.admin.getFinanceStats();

      expect(result.summary?.totalGmv).toBe(2000);
      expect(result.summary?.orderCount).toBe(2);
      // Verify realized-order WHERE clause was applied to topSellers, summary, and monthlyTrend
      expect(topSellers.calls.whereArgs).toHaveLength(1);
      expect(topSellers.calls.whereArgs[0]).toBeDefined();
      expect(summary.calls.whereArgs).toHaveLength(1);
      expect(summary.calls.whereArgs[0]).toBeDefined();
      expect(monthlyTrend.calls.whereArgs).toHaveLength(1);
      expect(monthlyTrend.calls.whereArgs[0]).toBeDefined();
    });

    it("returns paginated audit events from getAuditEvents", async () => {
      const countQuery = makeChainableSelect([{ count: 3 }]);
      const db = {
        select: vi.fn(() => countQuery.builder),
        query: {
          auditEvents: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: "evt-1",
                actorType: "admin",
                actorId: ADMIN_ID,
                action: "user.suspended",
                entityType: "user",
                entityId: SELLER_ID,
                summary: "Suspended user seller@example.com.",
                metadata: { reason: "Policy violation" },
                createdAt: new Date("2026-12-01T10:00:00.000Z"),
                actor: {
                  id: ADMIN_ID,
                  name: "Admin User",
                  email: "admin@plankmarket.com",
                  role: "admin",
                },
              },
            ]),
          },
        },
      };
      const caller = createCaller(createAdminContext(db));

      const result = await caller.admin.getAuditEvents({
        action: "user.suspended",
        entityType: "user",
        page: 1,
        limit: 25,
      });

      expect(result.total).toBe(3);
      expect(result.totalPages).toBe(1);
      expect(result.events).toHaveLength(1);
      expect(result.events[0]?.action).toBe("user.suspended");
    });
  });
});
