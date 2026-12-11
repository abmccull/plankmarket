import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.SKIP_ENV_VALIDATION = "1";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/plankmarket_test";
process.env.SUPABASE_SERVICE_ROLE_KEY ??= "service-role-test";
process.env.UPSTASH_REDIS_REST_URL ??= "https://example.upstash.io";
process.env.UPSTASH_REDIS_REST_TOKEN ??= "upstash-token";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= "anon-test";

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
  getRedisClient: () => ({}),
}));

vi.mock("@/server/services/content-moderation", () => ({
  checkViolationStatus: vi.fn(),
}));

const appendAuditEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/server/services/audit-ledger", () => ({
  appendAuditEvent,
}));

const { createCallerFactory, createTRPCRouter } = await import("@/server/trpc");
const {
  inventoryIntegrationRouter,
} = await import("@/server/routers/inventory-integration");

const router = createTRPCRouter({
  inventoryIntegration: inventoryIntegrationRouter,
});

const createCaller = createCallerFactory(router);

function createCallerContext(overrides: Record<string, unknown> = {}) {
  return {
    db: overrides.db,
    authUser: { id: "auth-seller-1" },
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      role: "seller" as const,
      active: true,
      verificationStatus: "verified",
      businessName: "Seller Co",
      name: "Seller User",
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

describe("inventoryIntegrationRouter source creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates bearer sources and returns the plaintext key once", async () => {
    const returning = vi.fn().mockResolvedValue([
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Denver ERP",
        externalSourceId: "denver-erp",
        authMode: "bearer",
        status: "active",
        apiKeyHint: "pm_inv_...abc123",
      },
    ]);
    const values = vi.fn().mockReturnValue({ returning });
    const insert = vi.fn().mockReturnValue({ values });
    const db = {
      transaction: vi.fn(
        async (callback: (tx: { insert: typeof insert }) => unknown) =>
          callback({ insert }),
      ),
    };

    const caller = createCaller(createCallerContext({ db }));
    const result = await caller.inventoryIntegration.createSource({
      name: "Denver ERP",
      externalSourceId: "denver-erp",
      authMode: "bearer",
      staleAfterMinutes: 1440,
    });

    expect(result.source).toMatchObject({
      id: "22222222-2222-4222-8222-222222222222",
      name: "Denver ERP",
      externalSourceId: "denver-erp",
      authMode: "bearer",
      status: "active",
    });
    expect(result.apiKey).toMatch(/^pm_inv_/);
    expect(db.transaction).toHaveBeenCalledOnce();
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        sellerId: "11111111-1111-4111-8111-111111111111",
        authMode: "bearer",
      }),
    );
    expect(appendAuditEvent).toHaveBeenCalledOnce();
  });

  it("rejects signed source creation before any database write", async () => {
    const db = {
      transaction: vi.fn(),
    };

    const caller = createCaller(createCallerContext({ db }));

    await expect(
      caller.inventoryIntegration.createSource({
        name: "Legacy ERP",
        externalSourceId: "legacy-erp",
        authMode: "signed",
        staleAfterMinutes: 1440,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Signed inventory sources are no longer supported",
    });

    expect(db.transaction).not.toHaveBeenCalled();
    expect(appendAuditEvent).not.toHaveBeenCalled();
  });
});

describe("inventoryIntegrationRouter adminSetSourceStatus", () => {
  const SOURCE_ID = "22222222-2222-4222-8222-222222222222";
  const SELLER_ID = "11111111-1111-4111-8111-111111111111";
  const ADMIN_ID = "99999999-9999-4999-8999-999999999999";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createAdminContext(db: unknown) {
    return createCallerContext({
      db,
      authUser: { id: "auth-admin-1" },
      user: {
        id: ADMIN_ID,
        role: "admin" as const,
        active: true,
        verificationStatus: "verified",
        businessName: "PlankMarket Ops",
        name: "Admin Ops",
        proStatus: "active",
        proExpiresAt: null,
      },
    });
  }

  it("allows admins to pause an active seller feed and writes an audit event", async () => {
    const selectFor = vi.fn().mockResolvedValue([
      {
        id: SOURCE_ID,
        sellerId: SELLER_ID,
        name: "Denver ERP",
        status: "active",
      },
    ]);
    const select = vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({ for: selectFor })),
      })),
    }));
    const returning = vi.fn().mockResolvedValue([
      {
        id: SOURCE_ID,
        sellerId: SELLER_ID,
        status: "paused",
      },
    ]);
    const updateSet = vi.fn(() => ({
      where: vi.fn(() => ({ returning })),
    }));
    const update = vi.fn(() => ({ set: updateSet }));
    const tx = { select, update };
    const db = {
      transaction: vi.fn(
        async (callback: (executor: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const caller = createCaller(createAdminContext(db));
    const result = await caller.inventoryIntegration.adminSetSourceStatus({
      sourceId: SOURCE_ID,
      status: "paused",
      reason: "Misbehaving ERP webhook retries",
    });

    expect(result).toEqual({
      id: SOURCE_ID,
      sellerId: SELLER_ID,
      status: "paused",
    });
    expect(selectFor).toHaveBeenCalledWith("update");
    expect(appendAuditEvent).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        actorType: "admin",
        actorId: ADMIN_ID,
        action: "inventory.admin_source_status_changed",
        entityType: "inventory_source",
        entityId: SOURCE_ID,
        metadata: expect.objectContaining({
          sellerId: SELLER_ID,
          previousStatus: "active",
          nextStatus: "paused",
          reason: "Misbehaving ERP webhook retries",
        }),
      }),
    );
  });

  it("rejects resuming a revoked source", async () => {
    const select = vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          for: vi.fn().mockResolvedValue([
            {
              id: SOURCE_ID,
              sellerId: SELLER_ID,
              name: "Revoked Feed",
              status: "revoked",
            },
          ]),
        })),
      })),
    }));
    const db = {
      transaction: vi.fn(
        async (callback: (executor: { select: typeof select }) => Promise<unknown>) =>
          callback({ select }),
      ),
    };

    const caller = createCaller(createAdminContext(db));

    await expect(
      caller.inventoryIntegration.adminSetSourceStatus({
        sourceId: SOURCE_ID,
        status: "active",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "A revoked source cannot be resumed",
    });
    expect(appendAuditEvent).not.toHaveBeenCalled();
  });

  it("rejects non-admin callers with FORBIDDEN", async () => {
    const db = { transaction: vi.fn() };
    const caller = createCaller(createCallerContext({ db }));

    await expect(
      caller.inventoryIntegration.adminSetSourceStatus({
        sourceId: SOURCE_ID,
        status: "paused",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(db.transaction).not.toHaveBeenCalled();
  });
});
