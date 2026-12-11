import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  redisSet: vi.fn(),
  redisDel: vi.fn(),
  authenticateInventoryRequest: vi.fn(),
  processInventoryIngest: vi.fn(),
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: Object.assign(
    class MockRatelimit {
      limit = mocks.limit;
    },
    {
      slidingWindow: vi.fn(() => "sliding-window"),
    },
  ),
}));

vi.mock("@/lib/redis/client", () => ({
  getRedisClient: () => ({
    set: mocks.redisSet,
    del: mocks.redisDel,
  }),
}));

vi.mock("@/server/db", () => ({
  db: {},
}));

vi.mock("@/server/security/inventory-api-key", () => ({
  authenticateInventoryRequest: mocks.authenticateInventoryRequest,
}));

vi.mock("@/server/services/inventory-ingestion", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/server/services/inventory-ingestion")
    >();
  return {
    ...actual,
    processInventoryIngest: mocks.processInventoryIngest,
  };
});

const { POST } = await import("../route");

describe("POST /api/inventory/ingest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    mocks.redisSet.mockResolvedValue("OK");
    mocks.redisDel.mockResolvedValue(1);
    mocks.authenticateInventoryRequest.mockResolvedValue({
      ok: true,
      source: {
        id: "source-1",
        sellerId: "seller-1",
        keyRotatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      deliveryId: "delivery-123",
    });
    mocks.processInventoryIngest.mockResolvedValue({
      replayed: false,
      result: {
        processedCount: 1,
        updatedCount: 1,
        unmappedCount: 0,
      },
    });
  });

  it("rejects non-JSON requests with 415", async () => {
    const req = new NextRequest("https://www.plankmarket.com/api/inventory/ingest", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hello",
    });

    const res = await POST(req);
    expect(res.status).toBe(415);
    expect(mocks.authenticateInventoryRequest).not.toHaveBeenCalled();
  });

  it("rejects suspended or unverified seller API credentials with 403", async () => {
    mocks.authenticateInventoryRequest.mockResolvedValueOnce({
      ok: false,
      status: 403,
      code: "SELLER_INACTIVE",
    });

    const req = new NextRequest("https://www.plankmarket.com/api/inventory/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "batch-2026-001",
      },
      body: JSON.stringify({
        items: [{ externalItemId: "SKU-1", availableSqFt: 500 }],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.error.code).toBe("SELLER_INACTIVE");
    expect(mocks.processInventoryIngest).not.toHaveBeenCalled();
  });

  it("rejects missing or invalid Idempotency-Key headers with 400", async () => {
    const req = new NextRequest("https://www.plankmarket.com/api/inventory/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "short",
      },
      body: JSON.stringify({
        items: [{ externalItemId: "SKU-1", availableSqFt: 500 }],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error.code).toBe("INVALID_IDEMPOTENCY_KEY");
  });

  it("rejects replayed deliveries with 409 before invoking ingestion", async () => {
    mocks.redisSet.mockResolvedValueOnce(null);

    const req = new NextRequest("https://www.plankmarket.com/api/inventory/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "batch-2026-002",
      },
      body: JSON.stringify({
        items: [{ externalItemId: "SKU-1", availableSqFt: 500 }],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.error.code).toBe("REPLAYED_REQUEST");
    expect(mocks.processInventoryIngest).not.toHaveBeenCalled();
  });

  it("processes valid inventory updates and marks replay token completed", async () => {
    const req = new NextRequest("https://www.plankmarket.com/api/inventory/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "batch-2026-003",
      },
      body: JSON.stringify({
        items: [{ externalItemId: "SKU-1", availableSqFt: 1200 }],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      success: true,
      replayed: false,
      processedCount: 1,
      updatedCount: 1,
    });
    expect(mocks.processInventoryIngest).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: "source-1",
        sellerId: "seller-1",
        idempotencyKey: "batch-2026-003",
      }),
    );
    expect(mocks.redisSet).toHaveBeenCalledWith(
      "inventory:delivery:source-1:delivery-123",
      "completed",
      { ex: 600 },
    );
  });
});
