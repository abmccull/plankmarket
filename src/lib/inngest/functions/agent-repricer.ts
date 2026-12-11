import { inngest } from "../client";
import { db } from "@/server/db";
import {
  agentConfigs,
  agentActions,
  notifications,
  users,
  listings,
  orders,
} from "@/server/db/schema";
import { eq, and, asc, inArray, lt } from "drizzle-orm";
import { isPro } from "@/lib/pro";

const AGENT_REPRICER_USER_BATCH_SIZE = 25;
const OPEN_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
] as const;

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface AgentRepriceDecisionInput {
  currentPrice: number;
  originalPrice: number;
  dropPercent: number;
  floorPercent: number;
  listingFloorPrice?: number | null;
  currentBuyNowPrice?: number | null;
}

export interface AgentRepriceDecision {
  shouldReprice: boolean;
  newPrice: number;
  effectiveFloor: number;
  nextBuyNowPrice?: number;
}

export function computeAgentRepriceDecision(
  input: AgentRepriceDecisionInput,
): AgentRepriceDecision {
  const {
    currentPrice,
    originalPrice,
    dropPercent,
    floorPercent,
    listingFloorPrice,
    currentBuyNowPrice,
  } = input;

  const percentFloor = originalPrice * (floorPercent / 100);
  const explicitFloor =
    listingFloorPrice != null &&
    Number.isFinite(listingFloorPrice) &&
    listingFloorPrice > 0
      ? listingFloorPrice
      : 0;
  const effectiveFloor = Math.max(percentFloor, explicitFloor);

  if (
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0 ||
    !Number.isFinite(dropPercent) ||
    dropPercent <= 0
  ) {
    return {
      shouldReprice: false,
      newPrice: currentPrice,
      effectiveFloor: roundCurrency(effectiveFloor),
    };
  }

  const rawTarget = Math.max(
    currentPrice * (1 - dropPercent / 100),
    effectiveFloor,
  );
  const newPrice = roundCurrency(rawTarget);

  // Never raise prices, and skip negligible changes (< $0.01)
  if (
    !Number.isFinite(newPrice) ||
    newPrice <= 0 ||
    newPrice >= currentPrice ||
    currentPrice - newPrice < 0.01
  ) {
    return {
      shouldReprice: false,
      newPrice: currentPrice,
      effectiveFloor: roundCurrency(effectiveFloor),
    };
  }

  let nextBuyNowPrice: number | undefined;
  if (
    currentBuyNowPrice != null &&
    Number.isFinite(currentBuyNowPrice) &&
    (Math.abs(currentBuyNowPrice - currentPrice) < 0.01 ||
      currentBuyNowPrice > newPrice)
  ) {
    nextBuyNowPrice = newPrice;
  }

  return {
    shouldReprice: true,
    newPrice,
    effectiveFloor: roundCurrency(effectiveFloor),
    nextBuyNowPrice,
  };
}

export const agentRepricer = inngest.createFunction(
  { id: "agent-repricer", name: "AI Agent: Smart Repricing" },
  { cron: "0 6 * * *" }, // Daily at 6am UTC
  async ({ step }) => {
    const runAtIso = await step.run("capture-run-timestamp", async () =>
      new Date().toISOString(),
    );
    const runAt = new Date(runAtIso);

    // Step 1: Find all active, verified sellers with repricing enabled
    const configs = await step.run("load-configs", async () => {
      return db
        .select()
        .from(agentConfigs)
        .innerJoin(users, eq(agentConfigs.userId, users.id))
        .where(
          and(
            eq(agentConfigs.repricingEnabled, true),
            eq(users.active, true),
            eq(users.verificationStatus, "verified"),
          ),
        );
    });

    const eligibleEntries = configs.filter(({ users: user }) => {
      if (user.active !== true || user.verificationStatus !== "verified") {
        return false;
      }
      const proCheckable = {
        proStatus: user.proStatus ?? "free",
        proExpiresAt: user.proExpiresAt
          ? new Date(user.proExpiresAt as unknown as string)
          : null,
      };
      return isPro(proCheckable);
    });

    let repricedCount = 0;

    for (
      let offset = 0;
      offset < eligibleEntries.length;
      offset += AGENT_REPRICER_USER_BATCH_SIZE
    ) {
      const batchIndex = Math.floor(offset / AGENT_REPRICER_USER_BATCH_SIZE);
      const batch = eligibleEntries.slice(
        offset,
        offset + AGENT_REPRICER_USER_BATCH_SIZE,
      );

      const batchRepriced = await step.run(
        `reprice-batch-${batchIndex}`,
        async () => {
          let count = 0;

          for (const { agent_configs: config, users: user } of batch) {
            const staleDays = config.repricingStaleAfterDays ?? 14;
            const dropPercent = config.repricingDropPercent ?? 5;
            const floorPercent = config.repricingFloorPercent ?? 70;
            const staleDate = new Date(
              runAt.getTime() - staleDays * 24 * 60 * 60 * 1000,
            );

            // Find stale active listings with 0 offers
            const staleListings = await db.query.listings.findMany({
              where: and(
                eq(listings.sellerId, user.id),
                eq(listings.status, "active"),
                eq(listings.automaticMarkdownEnabled, false),
                lt(listings.updatedAt, staleDate),
                eq(listings.offerCount, 0),
              ),
              columns: { id: true },
            });

            for (const candidate of staleListings) {
              const applied = await db.transaction(async (tx) => {
                const [lockedListing] = await tx
                  .select()
                  .from(listings)
                  .where(
                    and(
                      eq(listings.id, candidate.id),
                      eq(listings.sellerId, user.id),
                      eq(listings.status, "active"),
                      eq(listings.automaticMarkdownEnabled, false),
                      lt(listings.updatedAt, staleDate),
                      eq(listings.offerCount, 0),
                    ),
                  )
                  .for("update");

                if (!lockedListing) return false;

                // Skip listings with any open or pending orders
                const [openOrder] = await tx
                  .select({ id: orders.id })
                  .from(orders)
                  .where(
                    and(
                      eq(orders.listingId, lockedListing.id),
                      inArray(orders.status, [...OPEN_ORDER_STATUSES]),
                    ),
                  )
                  .limit(1);

                if (openOrder) return false;

                const currentPrice = Number(lockedListing.askPricePerSqFt);
                const currentBuyNowPrice =
                  lockedListing.buyNowPrice == null
                    ? null
                    : Number(lockedListing.buyNowPrice);
                const explicitFloorPrice =
                  lockedListing.floorPrice == null
                    ? null
                    : Number(lockedListing.floorPrice);

                // Look up original price from first reprice action
                const [firstRepriceAction] = await tx
                  .select({ details: agentActions.details })
                  .from(agentActions)
                  .where(
                    and(
                      eq(agentActions.relatedId, lockedListing.id),
                      eq(agentActions.actionType, "listing_repriced"),
                      eq(agentActions.userId, user.id),
                    ),
                  )
                  .orderBy(asc(agentActions.createdAt))
                  .limit(1);

                const firstDetails = firstRepriceAction?.details as
                  | Record<string, unknown>
                  | undefined;
                const parsedOriginalPrice = Number(
                  firstDetails?.originalPrice ?? firstDetails?.oldPrice,
                );
                const originalPrice =
                  Number.isFinite(parsedOriginalPrice) &&
                  parsedOriginalPrice > 0
                    ? parsedOriginalPrice
                    : currentPrice;

                const decision = computeAgentRepriceDecision({
                  currentPrice,
                  originalPrice,
                  dropPercent,
                  floorPercent,
                  listingFloorPrice: explicitFloorPrice,
                  currentBuyNowPrice,
                });

                if (!decision.shouldReprice) return false;

                await tx
                  .update(listings)
                  .set({
                    askPricePerSqFt: decision.newPrice,
                    ...(decision.nextBuyNowPrice !== undefined
                      ? { buyNowPrice: decision.nextBuyNowPrice }
                      : {}),
                    updatedAt: runAt,
                  })
                  .where(eq(listings.id, lockedListing.id));

                await tx.insert(agentActions).values({
                  userId: user.id,
                  actionType: "listing_repriced",
                  relatedId: lockedListing.id,
                  details: {
                    originalPrice,
                    oldPrice: currentPrice,
                    newPrice: decision.newPrice,
                    oldBuyNowPrice: currentBuyNowPrice,
                    newBuyNowPrice:
                      decision.nextBuyNowPrice ?? currentBuyNowPrice,
                    effectiveFloor: decision.effectiveFloor,
                    dropPercent,
                    reason: `No offers after ${staleDays} days`,
                  },
                });

                await tx.insert(notifications).values({
                  userId: user.id,
                  type: "system",
                  title: "Listing Repriced",
                  message: `Your AI agent reduced the price from $${currentPrice.toFixed(2)} to $${decision.newPrice.toFixed(2)}/sqft on a stale listing.`,
                  data: { listingId: lockedListing.id },
                  read: false,
                });

                return true;
              });

              if (applied) {
                count++;
              }
            }
          }

          return count;
        },
      );

      repricedCount += batchRepriced;
    }

    return {
      eligibleSellers: eligibleEntries.length,
      repricedCount,
    };
  },
);

