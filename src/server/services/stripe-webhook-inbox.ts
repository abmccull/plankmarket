import type Stripe from "stripe";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { stripeWebhookEvents } from "@/server/db/schema";
import { STRIPE_WEBHOOK_PROCESSING_LEASE_MS } from "./stripe-webhook-policy";
import { openReconciliationCase } from "./reconciliation-cases";

export const MAX_WEBHOOK_ATTEMPTS = 12;
const WEBHOOK_BASE_RETRY_DELAY_MS = 30_000;
const WEBHOOK_MAX_RETRY_DELAY_MS = 60 * 60 * 1_000;

export function calculateWebhookRetryDelayMs(attemptCount: number): number {
  const exponent = Math.max(0, attemptCount - 1);
  return Math.min(
    WEBHOOK_MAX_RETRY_DELAY_MS,
    WEBHOOK_BASE_RETRY_DELAY_MS * 2 ** exponent,
  );
}

export type StripeWebhookClaim =
  | { state: "claimed"; event: Stripe.Event; startedAt: Date }
  | { state: "completed" }
  | { state: "busy" }
  | { state: "missing" };

function serializeEvent(event: Stripe.Event): Record<string, unknown> {
  return JSON.parse(JSON.stringify(event)) as Record<string, unknown>;
}

export async function receiveStripeWebhookEvent(event: Stripe.Event): Promise<{
  completed: boolean;
}> {
  const receivedAt = new Date();
  const payload = serializeEvent(event);
  const inserted = await db
    .insert(stripeWebhookEvents)
    .values({
      id: event.id,
      eventType: event.type,
      processedAt: receivedAt,
      receivedAt,
      eventCreatedAt: new Date(event.created * 1_000),
      payload,
      status: "pending",
      attemptCount: 0,
      processingStartedAt: null,
      completedAt: null,
      lastError: null,
      nextRetryAt: null,
      deadLetteredAt: null,
    })
    .onConflictDoNothing()
    .returning({ id: stripeWebhookEvents.id });
  if (inserted.length > 0) return { completed: false };

  const existing = await db.query.stripeWebhookEvents.findFirst({
    where: eq(stripeWebhookEvents.id, event.id),
    columns: { status: true },
  });
  if (existing?.status === "completed") return { completed: true };
  if (existing?.status === "dead_letter") return { completed: false };

  await db
    .update(stripeWebhookEvents)
    .set({
      eventType: event.type,
      receivedAt,
      eventCreatedAt: new Date(event.created * 1_000),
      payload,
      status: "pending",
      processingStartedAt: null,
      completedAt: null,
      lastError: null,
      nextRetryAt: null,
    })
    .where(
      and(
        eq(stripeWebhookEvents.id, event.id),
        or(
          eq(stripeWebhookEvents.status, "pending"),
          eq(stripeWebhookEvents.status, "failed"),
        ),
      ),
    );
  return { completed: false };
}

export async function claimStripeWebhookEvent(
  eventId: string,
): Promise<StripeWebhookClaim> {
  const startedAt = new Date();
  const staleBefore = new Date(
    startedAt.getTime() - STRIPE_WEBHOOK_PROCESSING_LEASE_MS,
  );

  const claimed = await db
    .update(stripeWebhookEvents)
    .set({
      status: "processing",
      attemptCount: sql`${stripeWebhookEvents.attemptCount} + 1`,
      processingStartedAt: startedAt,
      completedAt: null,
      lastError: null,
    })
    .where(
      and(
        eq(stripeWebhookEvents.id, eventId),
        lt(stripeWebhookEvents.attemptCount, MAX_WEBHOOK_ATTEMPTS),
        or(
          eq(stripeWebhookEvents.status, "pending"),
          eq(stripeWebhookEvents.status, "failed"),
          and(
            eq(stripeWebhookEvents.status, "processing"),
            or(
              isNull(stripeWebhookEvents.processingStartedAt),
              lt(stripeWebhookEvents.processingStartedAt, staleBefore),
            ),
          ),
        ),
      ),
    )
    .returning({ payload: stripeWebhookEvents.payload });

  if (claimed[0]?.payload) {
    return {
      state: "claimed",
      event: claimed[0].payload as unknown as Stripe.Event,
      startedAt,
    };
  }

  const existing = await db.query.stripeWebhookEvents.findFirst({
    where: eq(stripeWebhookEvents.id, eventId),
    columns: { status: true, payload: true },
  });
  if (!existing) return { state: "missing" };
  if (existing.status === "completed") return { state: "completed" };
  if (!existing.payload) return { state: "missing" };
  return { state: "busy" };
}

export async function completeStripeWebhookEvent(
  eventId: string,
  startedAt: Date,
): Promise<void> {
  const [completed] = await db
    .update(stripeWebhookEvents)
    .set({
      status: "completed",
      completedAt: new Date(),
      processingStartedAt: null,
      lastError: null,
      nextRetryAt: null,
      deadLetteredAt: null,
    })
    .where(
      and(
        eq(stripeWebhookEvents.id, eventId),
        eq(stripeWebhookEvents.status, "processing"),
        eq(stripeWebhookEvents.processingStartedAt, startedAt),
      ),
    )
    .returning({ id: stripeWebhookEvents.id });
  if (!completed) throw new Error("Stripe webhook processing lease was lost");
}

export async function failStripeWebhookEvent(
  eventId: string,
  startedAt: Date,
  error: unknown,
): Promise<{ status: "failed" | "dead_letter"; attemptCount: number } | null> {
  const now = new Date();
  const errorMessage =
    error instanceof Error
      ? `${error.name}: ${error.message}`.slice(0, 1_000)
      : "UnknownError";

  const [current] = await db
    .select({
      id: stripeWebhookEvents.id,
      eventType: stripeWebhookEvents.eventType,
      attemptCount: stripeWebhookEvents.attemptCount,
    })
    .from(stripeWebhookEvents)
    .where(
      and(
        eq(stripeWebhookEvents.id, eventId),
        eq(stripeWebhookEvents.status, "processing"),
        eq(stripeWebhookEvents.processingStartedAt, startedAt),
      ),
    );
  if (!current) return null;

  const shouldDeadLetter = current.attemptCount >= MAX_WEBHOOK_ATTEMPTS;
  const nextRetryAt = shouldDeadLetter
    ? null
    : new Date(now.getTime() + calculateWebhookRetryDelayMs(current.attemptCount));
  const nextStatus = shouldDeadLetter ? "dead_letter" : "failed";

  const [updated] = await db
    .update(stripeWebhookEvents)
    .set({
      status: nextStatus,
      processingStartedAt: null,
      completedAt: null,
      lastError: errorMessage,
      nextRetryAt,
      deadLetteredAt: shouldDeadLetter ? now : null,
    })
    .where(
      and(
        eq(stripeWebhookEvents.id, eventId),
        eq(stripeWebhookEvents.status, "processing"),
        eq(stripeWebhookEvents.processingStartedAt, startedAt),
      ),
    )
    .returning({
      id: stripeWebhookEvents.id,
      eventType: stripeWebhookEvents.eventType,
      attemptCount: stripeWebhookEvents.attemptCount,
    });

  if (!updated) return null;

  if (shouldDeadLetter) {
    await openReconciliationCase(db, {
      caseKey: `stripe-webhook-dead-letter:${updated.id}`,
      type: "webhook_failure",
      source: "stripe",
      severity: "critical",
      title: `Stripe webhook dead-lettered (${updated.eventType})`,
      summary: `Stripe webhook ${updated.id} (${updated.eventType}) failed after ${updated.attemptCount} attempts and was moved to dead_letter: ${errorMessage}`,
      externalReference: updated.id,
      details: {
        eventId: updated.id,
        eventType: updated.eventType,
        attemptCount: updated.attemptCount,
        lastError: errorMessage,
      },
    });
  }

  return { status: nextStatus, attemptCount: updated.attemptCount };
}
