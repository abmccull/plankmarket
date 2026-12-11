import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "crypto";
import { db } from "@/server/db";
import { listingPromotions, promotionCredits } from "@/server/db/schema";
import { and, asc, eq, isNull, lt, lte, or } from "drizzle-orm";
import { env } from "@/env";
import { stripe } from "@/lib/stripe";
import { getRedisClient } from "@/lib/redis/client";
import {
  prepareExpiredPromotionRefund,
  reconcilePromotionRefundResult,
} from "@/server/services/promotion-refund-reconciliation";

// Vercel Cron: runs every hour
// Add to vercel.json: { "crons": [{ "path": "/api/cron/expire-promotions", "schedule": "0 * * * *" }] }
const EXPIRY_BATCH_SIZE = 50;
const ABANDONED_PENDING_CUTOFF_MS = 60 * 60 * 1000;
const CREDIT_RESTORE_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const CRON_LOCK_KEY = "cron:expire-promotions";
const CRON_LOCK_TTL_SECONDS = 600;
const RELEASE_LOCK_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

function safeCompareBearerToken(
  authHeader: string | null,
  expectedSecret: string,
): boolean {
  if (!authHeader?.startsWith("Bearer ")) return false;
  const providedToken = authHeader.slice("Bearer ".length);
  const expectedBuffer = Buffer.from(expectedSecret);
  const providedBuffer = Buffer.from(providedToken);

  if (expectedBuffer.length !== providedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, providedBuffer);
}

async function acquireCronLock(lockValue: string): Promise<boolean> {
  try {
    const client = getRedisClient() as Partial<{
      set: (
        key: string,
        value: string,
        opts: { nx: true; ex: number },
      ) => Promise<string | null>;
    }>;
    if (typeof client?.set !== "function") return true;
    const acquired = await client.set(CRON_LOCK_KEY, lockValue, {
      nx: true,
      ex: CRON_LOCK_TTL_SECONDS,
    });
    return acquired !== null;
  } catch (error) {
    console.warn("Redis lock unavailable for expire-promotions cron; continuing", {
      error,
    });
    return true;
  }
}

async function releaseCronLock(lockValue: string): Promise<void> {
  try {
    const client = getRedisClient() as Partial<{
      eval: (script: string, keys: string[], args: string[]) => Promise<unknown>;
    }>;
    if (typeof client?.eval !== "function") return;
    await client.eval(RELEASE_LOCK_LUA, [CRON_LOCK_KEY], [lockValue]);
  } catch (error) {
    console.warn("Failed to release expire-promotions cron lock", { error });
  }
}

export async function GET(req: NextRequest) {
  if (!env.CRON_SECRET) {
    console.error("CRON_SECRET is missing; rejecting cron request");
    return NextResponse.json(
      { error: "Cron endpoint misconfigured" },
      { status: 500 },
    );
  }

  // Verify cron secret to prevent unauthorized access
  const authHeader = req.headers.get("authorization");
  if (!safeCompareBearerToken(authHeader, env.CRON_SECRET)) {
    console.warn("Unauthorized cron access attempt", {
      path: req.nextUrl.pathname,
      userAgent: req.headers.get("user-agent"),
      hasAuthHeader: Boolean(authHeader),
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const lockValue = randomUUID();
  const acquired = await acquireCronLock(lockValue);
  if (!acquired) {
    return NextResponse.json({
      skipped: true,
      reason: "already_running",
    });
  }

  try {
    const now = new Date();
    const abandonedCutoff = new Date(
      now.getTime() - ABANDONED_PENDING_CUTOFF_MS,
    );

    // Include newly expired promotions, durable refund obligations ready for retry,
    // and abandoned pending promotions whose checkout was never completed.
    let candidates;
    let abandonedPending;
    try {
      [candidates, abandonedPending] = await Promise.all([
        db.query.listingPromotions.findMany({
          where: or(
            and(
              eq(listingPromotions.isActive, true),
              lt(listingPromotions.expiresAt, now),
            ),
            and(
              eq(listingPromotions.paymentStatus, "refund_pending"),
              or(
                isNull(listingPromotions.refundNextAttemptAt),
                lte(listingPromotions.refundNextAttemptAt, now),
              ),
            ),
          ),
          columns: { id: true },
          orderBy: [asc(listingPromotions.createdAt)],
          limit: EXPIRY_BATCH_SIZE,
        }),
        db.query.listingPromotions.findMany({
          where: and(
            eq(listingPromotions.paymentStatus, "pending"),
            eq(listingPromotions.isActive, false),
            isNull(listingPromotions.cancelledAt),
            lt(listingPromotions.createdAt, abandonedCutoff),
          ),
          columns: {
            id: true,
            sellerId: true,
            stripePaymentIntentId: true,
          },
          orderBy: [asc(listingPromotions.createdAt)],
          limit: EXPIRY_BATCH_SIZE,
        }),
      ]);
    } catch (err) {
      console.error("Failed to query promotion expiry work:", err);
      return NextResponse.json(
        { error: "Database query failed" },
        { status: 500 },
      );
    }

    let expiredCount = 0;
    let refundCount = 0;
    let refundPendingCount = 0;
    let reconciliationRequiredCount = 0;
    let abandonedCleanedCount = 0;
    const failures: Array<{ promotionId: string; error: string }> = [];

    for (const candidate of candidates) {
      try {
        const preparation = await prepareExpiredPromotionRefund(
          candidate.id,
          now,
          db,
        );
        if (!preparation) continue;
        if (preparation.expired) expiredCount++;

        const result = await reconcilePromotionRefundResult(
          preparation,
          now,
          db,
        );

        if (result.refundStatus === "refunded") {
          refundCount++;
        } else if (result.refundStatus === "refund_pending") {
          refundPendingCount++;
        } else if (result.refundStatus === "reconciliation_required") {
          reconciliationRequiredCount++;
          console.error("Promotion refund requires reconciliation", {
            promotionId: candidate.id,
            error: result.error,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unknown promotion expiry error";
        failures.push({ promotionId: candidate.id, error: message });
        console.error("Failed to process promotion expiry", {
          promotionId: candidate.id,
          error,
        });
      }
    }

    for (const pendingPromo of abandonedPending) {
      try {
        let creditApplied = 0;
        if (pendingPromo.stripePaymentIntentId) {
          const paymentIntent = await stripe.paymentIntents.retrieve(
            pendingPromo.stripePaymentIntentId,
          );
          if (
            paymentIntent.status === "succeeded" ||
            paymentIntent.status === "processing"
          ) {
            continue;
          }
          if (
            [
              "requires_payment_method",
              "requires_confirmation",
              "requires_action",
              "requires_capture",
            ].includes(paymentIntent.status)
          ) {
            await stripe.paymentIntents.cancel(paymentIntent.id);
          }
          const parsedCredit = Number(paymentIntent.metadata?.creditApplied);
          if (Number.isFinite(parsedCredit) && parsedCredit > 0) {
            creditApplied = parsedCredit;
          }
        }

        const cleaned = await db.transaction(async (tx) => {
          const [markedFailed] = await tx
            .update(listingPromotions)
            .set({
              paymentStatus: "failed",
              cancelledAt: now,
            })
            .where(
              and(
                eq(listingPromotions.id, pendingPromo.id),
                eq(listingPromotions.paymentStatus, "pending"),
                eq(listingPromotions.isActive, false),
                isNull(listingPromotions.cancelledAt),
              ),
            )
            .returning({ id: listingPromotions.id });

          if (!markedFailed) return false;

          if (creditApplied > 0) {
            await tx
              .insert(promotionCredits)
              .values({
                userId: pendingPromo.sellerId,
                amount: creditApplied,
                usedAmount: 0,
                source: "refund",
                stripeInvoiceId: `promotion-credit-restore:${pendingPromo.id}`,
                expiresAt: new Date(now.getTime() + CREDIT_RESTORE_WINDOW_MS),
              })
              .onConflictDoNothing();
          }

          return true;
        });

        if (cleaned) {
          abandonedCleanedCount++;
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unknown abandoned promotion cleanup error";
        failures.push({ promotionId: pendingPromo.id, error: message });
        console.error("Failed to clean up abandoned pending promotion", {
          promotionId: pendingPromo.id,
          error,
        });
      }
    }

    return NextResponse.json(
      {
        processed: candidates.length,
        expired: expiredCount,
        refunded: refundCount,
        refundPending: refundPendingCount,
        reconciliationRequired: reconciliationRequiredCount,
        abandonedCleaned: abandonedCleanedCount,
        failures,
      },
      { status: failures.length > 0 ? 500 : 200 },
    );
  } finally {
    await releaseCronLock(lockValue);
  }
}
