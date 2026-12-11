import { inngest } from "../client";
import { db } from "@/server/db";
import {
  agentConfigs,
  agentActions,
  notifications,
  users,
  savedSearches,
  listings,
} from "@/server/db/schema";
import { eq, and, gt, gte, inArray, lte, ne, type SQL } from "drizzle-orm";
import { isPro } from "@/lib/pro";
import {
  publicActiveListingWhere,
  type ListingVisibilityViewer,
} from "@/server/security/listing-visibility";
import { getDirectPurchaseUnitPriceSql } from "@/server/db/expressions/listing-pricing";

const AGENT_MONITOR_USER_BATCH_SIZE = 25;
const AGENT_MONITOR_FALLBACK_WINDOW_MS = 4 * 60 * 60 * 1000;

type MaterialTypeValue = (typeof listings.materialType.enumValues)[number];
type ConditionValue = (typeof listings.condition.enumValues)[number];

const VALID_MATERIAL_TYPES = new Set<string>(listings.materialType.enumValues);
const VALID_CONDITIONS = new Set<string>(listings.condition.enumValues);

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  }
  if (typeof value === "string" && value.trim().length > 0) {
    return [value.trim()];
  }
  return [];
}

function resolveFiniteNumber(
  primary: unknown,
  legacyFallback?: unknown,
): number | undefined {
  if (typeof primary === "number" && Number.isFinite(primary)) {
    return primary;
  }
  if (typeof legacyFallback === "number" && Number.isFinite(legacyFallback)) {
    return legacyFallback;
  }
  return undefined;
}

export function buildAgentMonitorListingConditions(input: {
  filters: Record<string, unknown>;
  since: Date;
  scanAt: Date;
  viewer: NonNullable<ListingVisibilityViewer>;
}): SQL[] {
  const { filters, since, scanAt, viewer } = input;
  const directPurchaseUnitPrice = getDirectPurchaseUnitPriceSql();
  const visibilityWhere = publicActiveListingWhere(scanAt, viewer);
  const conditions: SQL[] = [
    ...(visibilityWhere ? [visibilityWhere] : []),
    ne(listings.sellerId, viewer.id),
    gt(listings.createdAt, since),
    lte(listings.createdAt, scanAt),
  ];

  const materialTypes = normalizeStringArray(filters.materialType).filter(
    (entry): entry is MaterialTypeValue => VALID_MATERIAL_TYPES.has(entry),
  );
  if (materialTypes.length > 0) {
    conditions.push(inArray(listings.materialType, materialTypes));
  }

  const speciesList = normalizeStringArray(filters.species);
  if (speciesList.length > 0) {
    conditions.push(inArray(listings.species, speciesList));
  }

  const priceMin = resolveFiniteNumber(filters.priceMin, filters.minPrice);
  if (priceMin !== undefined) {
    conditions.push(gte(directPurchaseUnitPrice, priceMin));
  }

  const priceMax = resolveFiniteNumber(filters.priceMax, filters.maxPrice);
  if (priceMax !== undefined) {
    conditions.push(lte(directPurchaseUnitPrice, priceMax));
  }

  const conditionList = normalizeStringArray(filters.condition).filter(
    (entry): entry is ConditionValue => VALID_CONDITIONS.has(entry),
  );
  if (conditionList.length > 0) {
    conditions.push(inArray(listings.condition, conditionList));
  }

  const states = normalizeStringArray(filters.state);
  if (states.length > 0) {
    conditions.push(inArray(listings.locationState, states));
  }

  const minLotSize = resolveFiniteNumber(filters.minLotSize);
  if (minLotSize !== undefined) {
    conditions.push(gte(listings.totalSqFt, minLotSize));
  }

  const maxLotSize = resolveFiniteNumber(filters.maxLotSize);
  if (maxLotSize !== undefined) {
    conditions.push(lte(listings.totalSqFt, maxLotSize));
  }

  return conditions;
}

export const agentMonitor = inngest.createFunction(
  { id: "agent-monitor", name: "AI Agent: Monitor Listings" },
  { cron: "0 */4 * * *" }, // Every 4 hours
  async ({ step }) => {
    const scanAtIso = await step.run("capture-scan-timestamp", async () =>
      new Date().toISOString(),
    );
    const scanAt = new Date(scanAtIso);

    // Step 1: Find all active users with monitoring enabled, joined with user data
    const configs = await step.run("load-configs", async () => {
      return db
        .select()
        .from(agentConfigs)
        .innerJoin(users, eq(agentConfigs.userId, users.id))
        .where(
          and(
            eq(agentConfigs.monitorEnabled, true),
            eq(users.active, true),
          ),
        );
    });

    const eligibleUsers = configs
      .map(({ users: user }) => user)
      .filter((user) => {
        if (user.active !== true) return false;
        const proCheckable = {
          proStatus: user.proStatus ?? "free",
          proExpiresAt: user.proExpiresAt
            ? new Date(user.proExpiresAt as unknown as string)
            : null,
        };
        return isPro(proCheckable);
      });

    let matchesLogged = 0;

    for (
      let offset = 0;
      offset < eligibleUsers.length;
      offset += AGENT_MONITOR_USER_BATCH_SIZE
    ) {
      const batchIndex = Math.floor(offset / AGENT_MONITOR_USER_BATCH_SIZE);
      const batch = eligibleUsers.slice(
        offset,
        offset + AGENT_MONITOR_USER_BATCH_SIZE,
      );

      const batchMatches = await step.run(
        `scan-batch-${batchIndex}`,
        async () => {
          let batchCount = 0;

          for (const user of batch) {
            const searches = await db.query.savedSearches.findMany({
              where: and(
                eq(savedSearches.userId, user.id),
                eq(savedSearches.alertEnabled, true),
              ),
            });

            for (const search of searches) {
              const since =
                search.lastAgentMonitorAt ??
                new Date(scanAt.getTime() - AGENT_MONITOR_FALLBACK_WINDOW_MS);

              const filters = (search.filters ?? {}) as Record<string, unknown>;
              const conditions = buildAgentMonitorListingConditions({
                filters,
                since,
                scanAt,
                viewer: {
                  id: user.id,
                  role: user.role,
                  verificationStatus: user.verificationStatus,
                  businessState: user.businessState,
                },
              });

              const newListings = await db.query.listings.findMany({
                where: and(...conditions),
                limit: 10,
              });

              if (newListings.length > 0) {
                await db.insert(agentActions).values(
                  newListings.map((listing) => ({
                    userId: user.id,
                    actionType: "match_found" as const,
                    relatedId: listing.id,
                    details: { searchId: search.id, searchName: search.name },
                  })),
                );

                await db.insert(notifications).values({
                  userId: user.id,
                  type: "system",
                  title: `${newListings.length} New Match${newListings.length > 1 ? "es" : ""}`,
                  message: `Your saved search "${search.name}" found ${newListings.length} new listing${newListings.length > 1 ? "s" : ""}.`,
                  data: { searchId: search.id },
                  read: false,
                });

                batchCount += newListings.length;
              }

              // Advance agent monitor cursor independently from saved-search email alerts
              await db
                .update(savedSearches)
                .set({ lastAgentMonitorAt: scanAt })
                .where(eq(savedSearches.id, search.id));
            }
          }

          return batchCount;
        },
      );

      matchesLogged += batchMatches;
    }

    return {
      scannedUsers: eligibleUsers.length,
      matchesLogged,
    };
  },
);

