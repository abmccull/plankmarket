import { db } from "@/server/db";
import { contentViolations } from "@/server/db/schema";
import type { Detection } from "@/lib/content-filter/patterns";
import { redis } from "@/lib/redis/client";

const VIOLATION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function violationCounterKey(userId: string): string {
  return `violation-count:${userId}`;
}

/**
 * Log a content violation to the database.
 */
export async function logContentViolation(params: {
  userId: string;
  contentType: "message" | "listing" | "offer" | "review";
  contentBody: string;
  detections: Detection[];
}): Promise<void> {
  // Insert violation record
  await db.insert(contentViolations).values({
    userId: params.userId,
    contentType: params.contentType,
    contentBody: params.contentBody,
    detections: params.detections,
  });

  // Increment Redis counter for rate limiting (30-day TTL)
  const counterKey = violationCounterKey(params.userId);
  try {
    await redis.incr(counterKey);
    // Set TTL only if it's a new key (avoid resetting TTL on subsequent violations)
    const ttl = await redis.ttl(counterKey);
    if (ttl < 0) {
      await redis.expire(counterKey, VIOLATION_TTL_SECONDS);
    }
  } catch (error) {
    console.error("[content-moderation] Redis violation counter increment failed", {
      userId: params.userId,
      error: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

/**
 * Get the current violation count for a user (from Redis for performance).
 */
export async function getViolationCount(userId: string): Promise<number> {
  try {
    const count = await redis.get(violationCounterKey(userId));
    return typeof count === "number" ? count : parseInt(count as string, 10) || 0;
  } catch (error) {
    console.error("[content-moderation] Redis violation count lookup failed", {
      userId,
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return 0;
  }
}

/**
 * Reset a user's violation counter (e.g., after admin unsuspend).
 */
export async function resetUserViolationCount(userId: string): Promise<void> {
  try {
    await redis.del(violationCounterKey(userId));
  } catch (error) {
    console.error("[content-moderation] Redis violation count reset failed", {
      userId,
      error: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

/**
 * Decrement a user's violation counter by 1 (e.g., when marking a violation as a false positive).
 * Removes the key if the resulting count is <= 0.
 */
export async function decrementUserViolationCount(
  userId: string,
): Promise<number> {
  const key = violationCounterKey(userId);
  try {
    const current = await getViolationCount(userId);
    if (current <= 1) {
      await redis.del(key);
      return 0;
    }
    const next = await redis.decr(key);
    if (next <= 0) {
      await redis.del(key);
      return 0;
    }
    return next;
  } catch (error) {
    console.error("[content-moderation] Redis violation count decrement failed", {
      userId,
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return 0;
  }
}

/**
 * Check if a user should be rate-limited or suspended based on violation count.
 * Returns the enforcement action to take.
 */
export async function checkViolationStatus(userId: string): Promise<{
  allowed: boolean;
  action: "none" | "warning" | "rate_limit" | "suspend";
  violationCount: number;
}> {
  const count = await getViolationCount(userId);

  if (count >= 5) {
    return { allowed: false, action: "suspend", violationCount: count };
  }
  if (count >= 3) {
    return { allowed: true, action: "rate_limit", violationCount: count };
  }
  if (count >= 1) {
    return { allowed: true, action: "warning", violationCount: count };
  }
  return { allowed: true, action: "none", violationCount: count };
}
