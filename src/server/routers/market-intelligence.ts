import { createTRPCRouter, sellerProcedure } from "../trpc";
import {
  buyerRequests,
  listings,
  offers,
  savedSearches,
  users,
} from "../db/schema";
import { eq, and, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { isPro } from "@/lib/pro";
import { savedSearchMaterialOverlapWhere } from "@/server/market-intelligence/saved-search-demand";
import { publicActiveListingWhere } from "@/server/security/listing-visibility";

const PRO_GATE_MESSAGE =
  "Market Intelligence is a Pro feature. Upgrade to Pro for pricing benchmarks, demand signals, and trending categories.";

export const marketIntelligenceRouter = createTRPCRouter({
  /**
   * getOverview — Pricing benchmarks per material type the seller is active in.
   * Compares seller's avg price vs market avg price and shows category listing counts.
   */
  getOverview: sellerProcedure.query(async ({ ctx }) => {
    if (!isPro(ctx.user)) {
      throw new TRPCError({ code: "FORBIDDEN", message: PRO_GATE_MESSAGE });
    }

    const now = new Date();
    // Get seller's distinct active material types
    const sellerMaterials = await ctx.db
      .selectDistinct({ materialType: listings.materialType })
      .from(listings)
      .where(
        and(eq(listings.sellerId, ctx.user.id), eq(listings.status, "active"))
      );

    const materialTypes = sellerMaterials
      .map((m) => m.materialType)
      .filter(Boolean);

    if (materialTypes.length === 0) {
      return { materials: [] };
    }

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // For each material type: market avg, seller avg, active public count, new in 30d
    const marketStats = await ctx.db
      .select({
        materialType: listings.materialType,
        marketAvgPrice: sql<number>`coalesce(avg(${listings.askPricePerSqFt})::float, 0)`,
        activeListings: sql<number>`count(*)::int`,
        newLast30d: sql<number>`count(CASE WHEN ${listings.createdAt} >= ${thirtyDaysAgo} THEN 1 END)::int`,
      })
      .from(listings)
      .where(
        and(
          publicActiveListingWhere(now),
          inArray(listings.materialType, materialTypes)
        )
      )
      .groupBy(listings.materialType);

    const sellerStats = await ctx.db
      .select({
        materialType: listings.materialType,
        sellerAvgPrice: sql<number>`coalesce(avg(${listings.askPricePerSqFt})::float, 0)`,
        sellerListings: sql<number>`count(*)::int`,
      })
      .from(listings)
      .where(
        and(
          eq(listings.sellerId, ctx.user.id),
          eq(listings.status, "active"),
          inArray(listings.materialType, materialTypes)
        )
      )
      .groupBy(listings.materialType);

    const sellerMap = new Map(
      sellerStats.map((s) => [s.materialType, s])
    );

    const materials = marketStats.map((m) => {
      const seller = sellerMap.get(m.materialType);
      const marketAvg = Math.round(m.marketAvgPrice * 100) / 100;
      const sellerAvg = seller
        ? Math.round(seller.sellerAvgPrice * 100) / 100
        : 0;
      const diff = marketAvg > 0 ? Math.round(((sellerAvg - marketAvg) / marketAvg) * 10000) / 100 : 0;

      return {
        materialType: m.materialType,
        marketAvgPrice: marketAvg,
        sellerAvgPrice: sellerAvg,
        priceDiffPercent: diff,
        activeListings: m.activeListings,
        newLast30d: m.newLast30d,
        sellerListings: seller?.sellerListings ?? 0,
      };
    });

    return { materials };
  }),

  /**
   * getDemandSignals — Demand indicators for the seller's material types.
   * Shows saved search alerts, buyer requests, offer activity, and avg offer-to-ask ratio.
   */
  getDemandSignals: sellerProcedure.query(async ({ ctx }) => {
    if (!isPro(ctx.user)) {
      throw new TRPCError({ code: "FORBIDDEN", message: PRO_GATE_MESSAGE });
    }

    const now = new Date();
    // Get seller's distinct active material types
    const sellerMaterials = await ctx.db
      .selectDistinct({ materialType: listings.materialType })
      .from(listings)
      .where(
        and(eq(listings.sellerId, ctx.user.id), eq(listings.status, "active"))
      );

    const materialTypes = sellerMaterials
      .map((m) => m.materialType)
      .filter(Boolean);

    if (materialTypes.length === 0) {
      return { signals: [] };
    }

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const materialSqlList = sql.join(
      materialTypes.map((mt) => sql`${mt}`),
      sql`, `,
    );

    // 1. Saved search demand (overall + per-material via single GROUP BY + broad count),
    // 2. Non-expired open buyer requests per material via single GROUP BY,
    // 3. Offers in last 30 days per material via GROUP BY.
    const [
      savedSearchCounts,
      broadSavedSearchRows,
      specificSavedSearchRows,
      requestCountsByType,
      offerStats,
    ] = await Promise.all([
      ctx.db
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(savedSearches)
        .innerJoin(users, eq(savedSearches.userId, users.id))
        .where(
          and(
            eq(savedSearches.alertEnabled, true),
            eq(users.role, "buyer"),
            eq(users.active, true),
            savedSearchMaterialOverlapWhere(materialTypes),
          ),
        ),
      ctx.db
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(savedSearches)
        .innerJoin(users, eq(savedSearches.userId, users.id))
        .where(
          and(
            eq(savedSearches.alertEnabled, true),
            eq(users.role, "buyer"),
            eq(users.active, true),
            sql`(
              ${savedSearches.filters}->'materialType' is null
              or (
                jsonb_typeof(${savedSearches.filters}->'materialType') = 'array'
                and jsonb_array_length(${savedSearches.filters}->'materialType') = 0
              )
            )`,
          ),
        ),
      ctx.db
        .select({
          materialType: sql<string>`selected_material.value`,
          count: sql<number>`count(distinct ${savedSearches.id})::int`,
        })
        .from(savedSearches)
        .innerJoin(users, eq(savedSearches.userId, users.id))
        .innerJoin(
          sql`lateral jsonb_array_elements_text(
            case
              when jsonb_typeof(${savedSearches.filters}->'materialType') = 'array'
                then ${savedSearches.filters}->'materialType'
              else '[]'::jsonb
            end
          ) as selected_material(value)`,
          sql`true`,
        )
        .where(
          and(
            eq(savedSearches.alertEnabled, true),
            eq(users.role, "buyer"),
            eq(users.active, true),
            sql`selected_material.value in (${materialSqlList})`,
          ),
        )
        .groupBy(sql`selected_material.value`),
      ctx.db
        .select({
          materialType: sql<string>`req_material.value`,
          requestCount: sql<number>`count(distinct ${buyerRequests.id})::int`,
        })
        .from(buyerRequests)
        .innerJoin(users, eq(buyerRequests.buyerId, users.id))
        .innerJoin(
          sql`lateral jsonb_array_elements_text(
            case
              when jsonb_typeof(${buyerRequests.materialTypes}) = 'array'
                then ${buyerRequests.materialTypes}
              else '[]'::jsonb
            end
          ) as req_material(value)`,
          sql`true`,
        )
        .where(
          and(
            eq(buyerRequests.status, "open"),
            eq(users.active, true),
            or(
              isNull(buyerRequests.expiresAt),
              gt(buyerRequests.expiresAt, now),
            ),
            sql`req_material.value in (${materialSqlList})`,
          ),
        )
        .groupBy(sql`req_material.value`),
      ctx.db
        .select({
          materialType: listings.materialType,
          offerCount: sql<number>`count(*)::int`,
          avgOfferToAsk: sql<number>`coalesce(
            avg(
              CASE WHEN ${listings.askPricePerSqFt} > 0
              THEN (${offers.offerPricePerSqFt})::float / (${listings.askPricePerSqFt})::float * 100.0
              ELSE NULL END
            ), 0)::float`,
        })
        .from(offers)
        .innerJoin(listings, eq(offers.listingId, listings.id))
        .where(
          and(
            gte(offers.createdAt, thirtyDaysAgo),
            inArray(listings.materialType, materialTypes)
          )
        )
        .groupBy(listings.materialType),
    ]);

    const matchingAlertedSearches = savedSearchCounts[0]?.count ?? 0;
    const broadSavedSearchCount = broadSavedSearchRows[0]?.count ?? 0;

    const offerMap = new Map(offerStats.map((o) => [o.materialType, o]));
    const requestMap = new Map(
      requestCountsByType.map((r) => [r.materialType, r.requestCount])
    );
    const specificSavedSearchMap = new Map(
      specificSavedSearchRows.map((result) => [
        result.materialType,
        result.count,
      ]),
    );

    const signals = materialTypes.map((mt) => {
      const offerData = offerMap.get(mt);
      const requestCount = requestMap.get(mt) ?? 0;
      const offerCount = offerData?.offerCount ?? 0;
      const avgOfferToAsk = offerData
        ? Math.round(offerData.avgOfferToAsk * 10) / 10
        : 0;

      // Simple demand level heuristic
      const score = requestCount * 2 + offerCount;
      const demandLevel: "Low" | "Medium" | "High" =
        score >= 10 ? "High" : score >= 3 ? "Medium" : "Low";

      return {
        materialType: mt,
        buyerRequests: requestCount,
        matchingSavedSearches:
          broadSavedSearchCount + (specificSavedSearchMap.get(mt) ?? 0),
        recentOffers: offerCount,
        avgOfferToAskPercent: avgOfferToAsk,
        demandLevel,
      };
    });

    return {
      signals,
      matchingAlertedSearches,
    };
  }),

  /**
   * getTrending — Top 10 material types across the platform by activity.
   * Combines new listings, offers, and view counts over the last 30 days.
   */
  getTrending: sellerProcedure.query(async ({ ctx }) => {
    if (!isPro(ctx.user)) {
      throw new TRPCError({ code: "FORBIDDEN", message: PRO_GATE_MESSAGE });
    }

    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // New public active listings in last 30 days by material type
    const newListings = await ctx.db
      .select({
        materialType: listings.materialType,
        newListings: sql<number>`count(*)::int`,
        totalViews: sql<number>`coalesce(sum(${listings.viewsCount}), 0)::int`,
      })
      .from(listings)
      .where(
        and(
          publicActiveListingWhere(now),
          gte(listings.createdAt, thirtyDaysAgo)
        )
      )
      .groupBy(listings.materialType);

    // Offers in last 30 days by material type
    const recentOffers = await ctx.db
      .select({
        materialType: listings.materialType,
        offerCount: sql<number>`count(*)::int`,
      })
      .from(offers)
      .innerJoin(listings, eq(offers.listingId, listings.id))
      .where(gte(offers.createdAt, thirtyDaysAgo))
      .groupBy(listings.materialType);

    const offerMap = new Map(
      recentOffers.map((o) => [o.materialType, o.offerCount])
    );

    // Combine and rank by composite score: newListings + offers + views/100
    const trending = newListings
      .map((nl) => {
        const offerCount = offerMap.get(nl.materialType) ?? 0;
        const score = nl.newListings + offerCount + Math.floor(nl.totalViews / 100);

        return {
          materialType: nl.materialType,
          newListings: nl.newListings,
          offers: offerCount,
          views: nl.totalViews,
          score,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    return { trending };
  }),
});
