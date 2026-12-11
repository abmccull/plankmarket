/**
 * Pro membership helpers.
 *
 * Central module for checking Pro status and enforcing free-tier limits.
 */

export type ProStatus = "free" | "active" | "trialing" | "past_due" | "cancelled";

export interface ProCheckable {
  proStatus: string;
  proExpiresAt: Date | null;
}

export const PRO_PAST_DUE_GRACE_DAYS = 7;
export const PRO_PAST_DUE_GRACE_MS =
  PRO_PAST_DUE_GRACE_DAYS * 24 * 60 * 60 * 1000;

/**
 * Returns true if the user currently has Pro access.
 * Includes grace periods:
 * - cancelled users retain access until proExpiresAt;
 * - past_due users retain access only while within their 7-day grace window
 *   (or while proExpiresAt is unset for backward compatibility).
 */
export function isPro(user: ProCheckable, now = new Date()): boolean {
  if (user.proStatus === "active" || user.proStatus === "trialing") {
    return true;
  }
  if (user.proStatus === "past_due") {
    if (!user.proExpiresAt) return true;
    const maxGraceEnd = new Date(now.getTime() + PRO_PAST_DUE_GRACE_MS);
    return user.proExpiresAt > now && user.proExpiresAt <= maxGraceEnd;
  }
  // Grace period: cancelled but paid period hasn't ended yet
  if (
    user.proStatus === "cancelled" &&
    user.proExpiresAt &&
    user.proExpiresAt > now
  ) {
    return true;
  }
  return false;
}

export const FREE_LIMITS = {
  activeListings: 10,
  savedSearches: 3,
} as const;

/** Monthly promotion credit amount granted to Pro subscribers (in dollars). */
export const PRO_MONTHLY_CREDIT = 15;
