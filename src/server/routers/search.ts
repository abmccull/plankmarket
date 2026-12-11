import {
  createTRPCRouter,
  publicReadProcedure,
  protectedProcedure,
} from "../trpc";
import { savedSearches, listings } from "../db/schema";
import { and, eq, desc, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { listingFilterSchema } from "@/lib/validators/listing";
import type { SearchFilters } from "@/types";
import { isPro, FREE_LIMITS } from "@/lib/pro";
import { publicActiveListingWhere } from "@/server/security/listing-visibility";
import {
  buildPublicReadCacheKey,
  readPublicReadCache,
  writePublicReadCache,
} from "@/server/services/public-read-cache";

type FacetCount = { value: string | null; count: number };
type SearchFacetResponse = {
  materialType: FacetCount[];
  condition: FacetCount[];
  state: FacetCount[];
};

export const searchRouter = createTRPCRouter({
  // Save a search
  saveSearch: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        filters: listingFilterSchema,
        alertEnabled: z.boolean().default(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        // Free-tier saved search limit check under per-user advisory lock
        if (!isPro(ctx.user)) {
          if (typeof tx.execute === "function") {
            await tx.execute(
              sql`select pg_advisory_xact_lock(hashtext(${`saved-searches:${ctx.user.id}`}))`,
            );
          }
          const [count] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(savedSearches)
            .where(eq(savedSearches.userId, ctx.user.id));
          if ((count?.count ?? 0) >= FREE_LIMITS.savedSearches) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: `Free accounts are limited to ${FREE_LIMITS.savedSearches} saved searches. Upgrade to Pro for unlimited saved searches.`,
            });
          }
        }

        const [search] = await tx
          .insert(savedSearches)
          .values({
            userId: ctx.user.id,
            name: input.name,
            filters: input.filters as SearchFilters,
            alertEnabled: input.alertEnabled,
          })
          .returning();

        return search;
      });
    }),

  // Get saved searches
  getMySavedSearches: protectedProcedure.query(async ({ ctx }) => {
    const searches = await ctx.db.query.savedSearches.findMany({
      where: eq(savedSearches.userId, ctx.user.id),
      orderBy: desc(savedSearches.createdAt),
    });

    return searches;
  }),

  // Update saved search
  updateSavedSearch: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).max(255).optional(),
        filters: listingFilterSchema.optional(),
        alertEnabled: z.boolean().optional(),
        alertFrequency: z.enum(["instant", "daily", "weekly"]).optional(),
        alertChannels: z.array(z.enum(["in_app", "email"])).min(1).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.query.savedSearches.findFirst({
        where: eq(savedSearches.id, input.id),
      });

      if (!existing || existing.userId !== ctx.user.id) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Saved search not found",
        });
      }

      const updateData: Record<string, unknown> = { updatedAt: new Date() };
      if (input.name !== undefined) updateData.name = input.name;
      if (input.filters !== undefined)
        updateData.filters = input.filters as SearchFilters;
      if (input.alertEnabled !== undefined)
        updateData.alertEnabled = input.alertEnabled;
      if (input.alertFrequency !== undefined)
        updateData.alertFrequency = input.alertFrequency;
      if (input.alertChannels !== undefined)
        updateData.alertChannels = input.alertChannels;

      const [updated] = await ctx.db
        .update(savedSearches)
        .set(updateData)
        .where(eq(savedSearches.id, input.id))
        .returning();

      return updated;
    }),

  // Delete saved search — with ownership check
  deleteSavedSearch: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(savedSearches)
        .where(
          and(
            eq(savedSearches.id, input.id),
            eq(savedSearches.userId, ctx.user.id)
          )
        );

      return { success: true };
    }),

  // Get search facet counts (for filter sidebar)
  getFacets: publicReadProcedure.query(async ({ ctx }) => {
    const anonymousCacheKey = ctx.user
      ? null
      : buildPublicReadCacheKey("search-facets", null);
    const cached = await readPublicReadCache<SearchFacetResponse>(
      anonymousCacheKey,
    );
    if (cached) return cached;

    const { db } = ctx;
    const visibleListings = publicActiveListingWhere(new Date(), ctx.user);

    const [materialCounts, conditionCounts, stateCounts] = await Promise.all([
      db
        .select({
          value: listings.materialType,
          count: sql<number>`count(*)::int`,
        })
        .from(listings)
        .where(visibleListings)
        .groupBy(listings.materialType),

      db
        .select({
          value: listings.condition,
          count: sql<number>`count(*)::int`,
        })
        .from(listings)
        .where(visibleListings)
        .groupBy(listings.condition),

      db
        .select({
          value: listings.locationState,
          count: sql<number>`count(*)::int`,
        })
        .from(listings)
        .where(visibleListings)
        .groupBy(listings.locationState),
    ]);

    const response: SearchFacetResponse = {
      materialType: materialCounts,
      condition: conditionCounts,
      state: stateCounts,
    };
    await writePublicReadCache(anonymousCacheKey, response, 60);
    return response;
  }),
});
