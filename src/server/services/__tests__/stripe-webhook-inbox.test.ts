import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const updates: Array<Record<string, unknown>> = [];
  const selectWhere = vi.fn();
  const updateReturning = vi.fn();
  const db = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: selectWhere,
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((values: Record<string, unknown>) => {
        updates.push(values);
        return {
          where: vi.fn(() => ({
            returning: updateReturning,
          })),
        };
      }),
    })),
  };
  return {
    updates,
    selectWhere,
    updateReturning,
    db,
    openReconciliationCase: vi.fn(async () => ({})),
  };
});

vi.mock("@/server/db", () => ({
  db: mocks.db,
}));

vi.mock("@/server/services/reconciliation-cases", () => ({
  openReconciliationCase: mocks.openReconciliationCase,
}));

import {
  calculateWebhookRetryDelayMs,
  failStripeWebhookEvent,
  MAX_WEBHOOK_ATTEMPTS,
} from "../stripe-webhook-inbox";

describe("stripe webhook inbox backoff & dead-lettering (C-4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updates.length = 0;
  });

  it("computes exponential backoff starting at 30s and capped at 60 minutes", () => {
    expect(calculateWebhookRetryDelayMs(1)).toBe(30_000);
    expect(calculateWebhookRetryDelayMs(2)).toBe(60_000);
    expect(calculateWebhookRetryDelayMs(3)).toBe(120_000);
    expect(calculateWebhookRetryDelayMs(10)).toBe(3_600_000);
    expect(calculateWebhookRetryDelayMs(20)).toBe(3_600_000);
  });

  it("schedules nextRetryAt when attempts are below MAX_WEBHOOK_ATTEMPTS", async () => {
    const startedAt = new Date("2026-07-30T12:00:00.000Z");
    const row = {
      id: "evt_retry_1",
      eventType: "charge.refunded",
      attemptCount: 2,
    };
    mocks.selectWhere.mockResolvedValue([row]);
    mocks.updateReturning.mockResolvedValue([row]);

    await failStripeWebhookEvent(
      "evt_retry_1",
      startedAt,
      new Error("Temporary Stripe timeout"),
    );

    expect(mocks.updates).toHaveLength(1);
    expect(mocks.updates[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        lastError: "Error: Temporary Stripe timeout",
        nextRetryAt: expect.any(Date),
        deadLetteredAt: null,
      }),
    );
    expect(mocks.openReconciliationCase).not.toHaveBeenCalled();
  });

  it("dead-letters poison-pill events at MAX_WEBHOOK_ATTEMPTS and opens a critical webhook_failure reconciliation case", async () => {
    const startedAt = new Date("2026-07-30T12:00:00.000Z");
    const row = {
      id: "evt_poison_1",
      eventType: "charge.refunded",
      attemptCount: MAX_WEBHOOK_ATTEMPTS,
    };
    mocks.selectWhere.mockResolvedValue([row]);
    mocks.updateReturning.mockResolvedValue([row]);

    await failStripeWebhookEvent(
      "evt_poison_1",
      startedAt,
      new Error("Permanent schema mismatch"),
    );

    expect(mocks.updates.at(-1)).toEqual(
      expect.objectContaining({
        status: "dead_letter",
        nextRetryAt: null,
        deadLetteredAt: expect.any(Date),
        lastError: "Error: Permanent schema mismatch",
      }),
    );
    expect(mocks.openReconciliationCase).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({
        caseKey: "stripe-webhook-dead-letter:evt_poison_1",
        type: "webhook_failure",
        severity: "critical",
        externalReference: "evt_poison_1",
      }),
    );
  });
});
