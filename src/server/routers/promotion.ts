import {
  createTRPCRouter,
  publicProcedure,
  publicReadProcedure,
  sellerProcedure,
  adminProcedure,
  strictSellerProcedure,
} from "../trpc";
import {
  purchasePromotionSchema,
  cancelPromotionSchema,
} from "@/lib/validators/promotion";
import { listings, listingPromotions, promotionCredits } from "../db/schema";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { stripe } from "@/lib/stripe";
import {
  publicListingCardColumns,
  publicMediaColumns,
  publicSellerColumns,
  toPublicListingCard,
} from "@/server/security/public-data";
import { publicActiveListingWhere } from "@/server/security/listing-visibility";
import {
  prepareCancelledPromotionRefund,
  prepareExpiredPromotionRefund,
  PromotionNotActiveError,
  reconcilePromotionRefundResult,
} from "@/server/services/promotion-refund-reconciliation";
import {
  buildPublicReadCacheKey,
  readPublicReadCache,
  writePublicReadCache,
} from "@/server/services/public-read-cache";
import { FEATURES } from "@/lib/feature-flags";

type PublicListingDto = ReturnType<typeof toPublicListingCard>;
type PublicPromotionSummary = Pick<
  typeof listingPromotions.$inferSelect,
  "id" | "tier" | "startsAt" | "expiresAt"
>;

// Pricing matrix: tier × duration → price in dollars
const PRICING: Record<string, Record<number, number>> = {
  spotlight: { 7: 29, 14: 49, 30: 99 },
  featured: { 7: 79, 14: 139, 30: 249 },
  premium: { 7: 199, 14: 349, 30: 599 },
};

const PROMOTION_CREDIT_RESTORE_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Enforces the 30% category concentration cap while allowing a second distinct
 * seller to purchase slot #2 when only 1–2 total promotions exist in the category.
 */
export function exceedsPromotionCategoryCap(
  sellerCount: number,
  totalCount: number,
): boolean {
  if (totalCount <= 0) return false;
  if (totalCount < 3) {
    return sellerCount >= 1;
  }
  return (sellerCount + 1) / (totalCount + 1) > 0.3;
}

export const promotionRouter = createTRPCRouter({
  // Return the pricing matrix (no DB query)
  getPricing: publicProcedure.query(() => {
    return PRICING;
  }),

  // Purchase a promotion for a listing
  purchase: strictSellerProcedure
    .input(purchasePromotionSchema)
    .mutation(async ({ ctx, input }) => {
      if (!FEATURES.PROMOTIONS_ENABLED) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Listing promotions are not currently enabled.",
        });
      }

      // Validate listing exists, is active, and belongs to the seller
      const listing = await ctx.db.query.listings.findFirst({
        where: and(
          eq(listings.id, input.listingId),
          eq(listings.sellerId, ctx.user.id)
        ),
        with: {
          media: { columns: { id: true } },
        },
      });

      if (!listing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Listing not found or you do not own it",
        });
      }

      if (listing.status !== "active") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only active listings can be promoted",
        });
      }

      // Quality gate: 3+ photos, 100+ char description, verified seller
      if (listing.media.length < 3) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Listing must have at least 3 photos to be promoted",
        });
      }

      if (!listing.description || listing.description.length < 100) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Listing description must be at least 100 characters to be promoted",
        });
      }

      if (
        ctx.user.role !== "admin" &&
        ctx.user.verificationStatus !== "verified"
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only verified sellers can promote listings",
        });
      }

      // Check listing has been active for 24h+
      const listingAge =
        Date.now() - new Date(listing.createdAt).getTime();
      if (listingAge < 24 * 60 * 60 * 1000) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Listing must be active for at least 24 hours before promotion",
        });
      }

      // Check 30% category cap: seller can't hold >30% of promoted slots in same materialType
      const now = new Date();
      const [promotedInCategory] = await ctx.db
        .select({ count: sql<number>`count(*)::int` })
        .from(listingPromotions)
        .innerJoin(listings, eq(listingPromotions.listingId, listings.id))
        .where(
          and(
            eq(listings.materialType, listing.materialType),
            eq(listingPromotions.isActive, true),
            gt(listingPromotions.expiresAt, now),
            eq(listingPromotions.sellerId, ctx.user.id)
          )
        );

      const [totalPromotedInCategory] = await ctx.db
        .select({ count: sql<number>`count(*)::int` })
        .from(listingPromotions)
        .innerJoin(listings, eq(listingPromotions.listingId, listings.id))
        .where(
          and(
            eq(listings.materialType, listing.materialType),
            eq(listingPromotions.isActive, true),
            gt(listingPromotions.expiresAt, now)
          )
        );

      const sellerCount = promotedInCategory?.count ?? 0;
      const totalCount = totalPromotedInCategory?.count ?? 0;

      if (exceedsPromotionCategoryCap(sellerCount, totalCount)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "You cannot hold more than 30% of promoted slots in this category",
        });
      }

      // Calculate price
      const price = PRICING[input.tier]?.[input.durationDays];
      if (!price) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid tier or duration",
        });
      }
      const priceCents = Math.round(price * 100);
      const promotionExpiresAt = new Date(
        now.getTime() + input.durationDays * 24 * 60 * 60 * 1000,
      );

      // Atomically lock listing + credits in a single transaction, reserve credits
      // with a strict remainingCents === 0 assertion, and insert the promotion row
      // (active for full-credit, pending for Stripe checkout) before any external call.
      const reservation = await ctx.db.transaction(async (tx) => {
        const [lockedListing] = await tx
          .select({
            id: listings.id,
            status: listings.status,
            sellerId: listings.sellerId,
          })
          .from(listings)
          .where(
            and(
              eq(listings.id, input.listingId),
              eq(listings.sellerId, ctx.user.id),
            ),
          )
          .for("update");

        if (!lockedListing || lockedListing.status !== "active") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only active listings can be promoted",
          });
        }

        const [existingPromotion] = await tx
          .select({ id: listingPromotions.id })
          .from(listingPromotions)
          .where(
            and(
              eq(listingPromotions.listingId, input.listingId),
              isNull(listingPromotions.cancelledAt),
              or(
                and(
                  eq(listingPromotions.isActive, true),
                  gt(listingPromotions.expiresAt, now),
                ),
                eq(listingPromotions.paymentStatus, "pending"),
              ),
            ),
          )
          .limit(1);

        if (existingPromotion) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "This listing already has an active or pending promotion",
          });
        }

        const lockedCredits = await tx.execute(
          sql`SELECT id, amount, used_amount, expires_at
              FROM promotion_credits
              WHERE user_id = ${ctx.user.id}
                AND expires_at > now()
                AND used_amount < amount
              ORDER BY expires_at ASC
              FOR UPDATE`,
        );

        const availableCredits = (lockedCredits as unknown) as Array<{
          id: string;
          amount: number;
          used_amount: number;
          expires_at: Date;
        }>;

        const totalCreditCents = availableCredits.reduce((sum, c) => {
          const availCents = Math.max(
            0,
            Math.round(Number(c.amount) * 100) -
              Math.round(Number(c.used_amount) * 100),
          );
          return sum + availCents;
        }, 0);

        const creditToApplyCents = Math.min(totalCreditCents, priceCents);
        let remainingCents = creditToApplyCents;

        for (const credit of availableCredits) {
          if (remainingCents <= 0) break;
          const amountCents = Math.round(Number(credit.amount) * 100);
          const usedCents = Math.round(Number(credit.used_amount) * 100);
          const availableCents = Math.max(0, amountCents - usedCents);
          const deductCents = Math.min(availableCents, remainingCents);
          if (deductCents <= 0) continue;
          await tx
            .update(promotionCredits)
            .set({ usedAmount: (usedCents + deductCents) / 100 })
            .where(eq(promotionCredits.id, credit.id));
          remainingCents -= deductCents;
        }

        if (remainingCents !== 0) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Promotion credit balance changed concurrently. Please try again.",
          });
        }

        const creditApplied = creditToApplyCents / 100;
        const chargeAmountCents = priceCents - creditToApplyCents;

        if (chargeAmountCents === 0) {
          const [promotion] = await tx
            .insert(listingPromotions)
            .values({
              listingId: input.listingId,
              sellerId: ctx.user.id,
              tier: input.tier,
              durationDays: input.durationDays,
              pricePaid: price,
              startsAt: now,
              expiresAt: promotionExpiresAt,
              isActive: true,
              stripePaymentIntentId: null,
              paymentStatus: "succeeded",
            })
            .returning();

          await tx
            .update(listings)
            .set({
              promotionTier: input.tier,
              promotionExpiresAt,
              updatedAt: now,
            })
            .where(eq(listings.id, input.listingId));

          return {
            type: "full_credit" as const,
            promotionId: promotion.id,
            creditApplied,
          };
        }

        const [promotion] = await tx
          .insert(listingPromotions)
          .values({
            listingId: input.listingId,
            sellerId: ctx.user.id,
            tier: input.tier,
            durationDays: input.durationDays,
            pricePaid: price,
            startsAt: now,
            expiresAt: promotionExpiresAt,
            isActive: false,
            stripePaymentIntentId: null,
            paymentStatus: "pending",
          })
          .returning();

        return {
          type: "needs_stripe" as const,
          promotionId: promotion.id,
          creditApplied,
          chargeAmountCents,
        };
      });

      if (reservation.type === "full_credit") {
        return {
          promotionId: reservation.promotionId,
          clientSecret: null,
          price,
          creditApplied: reservation.creditApplied,
          paidViaCredits: true,
        };
      }

      // Create Stripe PaymentIntent outside DB lock with deterministic idempotency key.
      // If Stripe fails, cancel the pending promotion and restore reserved credits.
      let paymentIntent;
      try {
        paymentIntent = await stripe.paymentIntents.create(
          {
            amount: reservation.chargeAmountCents,
            currency: "usd",
            metadata: {
              type: "promotion",
              promotionId: reservation.promotionId,
              listingId: input.listingId,
              sellerId: ctx.user.id,
              tier: input.tier,
              durationDays: input.durationDays.toString(),
              creditApplied: reservation.creditApplied.toString(),
            },
          },
          {
            idempotencyKey: `promotion-payment-intent:${reservation.promotionId}`,
          },
        );

        await ctx.db
          .update(listingPromotions)
          .set({ stripePaymentIntentId: paymentIntent.id })
          .where(eq(listingPromotions.id, reservation.promotionId));
      } catch (error) {
        const failedAt = new Date();
        await ctx.db
          .transaction(async (tx) => {
            const [failedPromo] = await tx
              .update(listingPromotions)
              .set({
                paymentStatus: "failed",
                cancelledAt: failedAt,
              })
              .where(
                and(
                  eq(listingPromotions.id, reservation.promotionId),
                  eq(listingPromotions.paymentStatus, "pending"),
                  isNull(listingPromotions.cancelledAt),
                ),
              )
              .returning({ id: listingPromotions.id });

            if (failedPromo && reservation.creditApplied > 0) {
              await tx
                .insert(promotionCredits)
                .values({
                  userId: ctx.user.id,
                  amount: reservation.creditApplied,
                  usedAmount: 0,
                  source: "refund",
                  stripeInvoiceId: `promotion-credit-restore:${reservation.promotionId}`,
                  expiresAt: new Date(
                    failedAt.getTime() + PROMOTION_CREDIT_RESTORE_WINDOW_MS,
                  ),
                })
                .onConflictDoNothing();
            }
          })
          .catch((cleanupError) => {
            console.error(
              "Failed to clean up pending promotion after Stripe error",
              {
                promotionId: reservation.promotionId,
                cleanupError,
              },
            );
          });
        throw error;
      }

      return {
        promotionId: reservation.promotionId,
        clientSecret: paymentIntent.client_secret,
        price,
        creditApplied: reservation.creditApplied,
        paidViaCredits: false,
      };
    }),

  // Cancel an active promotion with pro-rata refund
  cancel: strictSellerProcedure
    .input(cancelPromotionSchema)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      let preparation;
      try {
        preparation = await prepareCancelledPromotionRefund({
          promotionId: input.promotionId,
          cancelledAt: now,
          expectedSellerId: ctx.user.id,
          database: ctx.db,
        });
      } catch (error) {
        if (error instanceof PromotionNotActiveError) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error.message,
            cause: error,
          });
        }
        throw error;
      }
      if (!preparation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Promotion not found",
        });
      }
      const result = await reconcilePromotionRefundResult(
        preparation,
        now,
        ctx.db,
      );

      return {
        refundAmountCents: result.refundAmountCents,
        refundAmountDollars: result.refundAmountCents / 100,
        refundStatus: result.refundStatus,
        stripeRefundId: result.stripeRefundId ?? null,
        requiresReconciliation:
          result.refundStatus === "reconciliation_required",
      };
    }),

  // Get all promotions for the current seller
  getMyPromotions: sellerProcedure
    .input(
      z.object({
        page: z.number().int().positive().default(1),
        limit: z.number().int().positive().max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const offset = (input.page - 1) * input.limit;

      const [items, countResult] = await Promise.all([
        ctx.db.query.listingPromotions.findMany({
          where: eq(listingPromotions.sellerId, ctx.user.id),
          with: {
            listing: {
              columns: {
                id: true,
                title: true,
                status: true,
                askPricePerSqFt: true,
                totalSqFt: true,
                viewsCount: true,
              },
              with: {
                media: {
                  orderBy: (media, { asc }) => [asc(media.sortOrder)],
                  limit: 1,
                },
              },
            },
          },
          orderBy: desc(listingPromotions.createdAt),
          limit: input.limit,
          offset,
        }),
        ctx.db
          .select({ count: sql<number>`count(*)::int` })
          .from(listingPromotions)
          .where(eq(listingPromotions.sellerId, ctx.user.id)),
      ]);

      const total = countResult[0]?.count ?? 0;

      return {
        items,
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.ceil(total / input.limit),
        hasMore: offset + items.length < total,
      };
    }),

  // Get the active promotion for a specific listing (public)
  getActiveForListing: publicReadProcedure
    .input(z.object({ listingId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const anonymousCacheKey = ctx.user
        ? null
        : buildPublicReadCacheKey("promotion-active", input);
      const cached = await readPublicReadCache<PublicPromotionSummary>(
        anonymousCacheKey,
      );
      if (cached) return cached;

      const promotion = await ctx.db.query.listingPromotions.findFirst({
        where: and(
          eq(listingPromotions.listingId, input.listingId),
          eq(listingPromotions.isActive, true),
          gt(listingPromotions.expiresAt, new Date())
        ),
        columns: {
          id: true,
          tier: true,
          startsAt: true,
          expiresAt: true,
        },
      });

      const response = promotion ?? null;
      if (response) {
        await writePublicReadCache(anonymousCacheKey, response, 30);
      }
      return response;
    }),

  // Get featured/premium listings for homepage (public)
  getFeatured: publicReadProcedure
    .input(z.object({ limit: z.number().int().positive().max(12).default(6) }))
    .query(async ({ ctx, input }) => {
      const anonymousCacheKey = ctx.user
        ? null
        : buildPublicReadCacheKey("promotion-featured", input);
      const cached = await readPublicReadCache<PublicListingDto[]>(
        anonymousCacheKey,
      );
      if (cached) return cached;

      const featuredListings = await ctx.db.query.listings.findMany({
        where: and(
          publicActiveListingWhere(new Date(), ctx.user),
          inArray(listings.promotionTier, ["featured", "premium"]),
          gt(listings.promotionExpiresAt, new Date())
        ),
        columns: publicListingCardColumns,
        with: {
          media: {
            columns: publicMediaColumns,
            orderBy: (media, { asc }) => [asc(media.sortOrder)],
            limit: 1,
          },
          seller: {
            columns: publicSellerColumns,
          },
        },
        orderBy: [
          desc(
            sql`CASE ${listings.promotionTier} WHEN 'premium' THEN 3 WHEN 'featured' THEN 2 ELSE 1 END`
          ),
          desc(listings.createdAt),
        ],
        limit: input.limit,
      });

      const response = featuredListings.map(toPublicListingCard);
      await writePublicReadCache(anonymousCacheKey, response, 30);
      return response;
    }),

  // Get premium listings for hero rotation (public)
  getPremiumHero: publicReadProcedure.query(async ({ ctx }) => {
    const anonymousCacheKey = ctx.user
      ? null
      : buildPublicReadCacheKey("promotion-premium-hero", null);
    const cached = await readPublicReadCache<PublicListingDto[]>(
      anonymousCacheKey,
    );
    if (cached) return cached;

    const premiumListings = await ctx.db.query.listings.findMany({
      where: and(
        publicActiveListingWhere(new Date(), ctx.user),
        eq(listings.promotionTier, "premium"),
        gt(listings.promotionExpiresAt, new Date())
      ),
      columns: publicListingCardColumns,
      with: {
        media: {
          columns: publicMediaColumns,
          orderBy: (media, { asc }) => [asc(media.sortOrder)],
          limit: 3,
        },
        seller: {
          columns: publicSellerColumns,
        },
      },
      orderBy: desc(listings.createdAt),
      limit: 5,
    });

    const response = premiumListings.map(toPublicListingCard);
    await writePublicReadCache(anonymousCacheKey, response, 30);
    return response;
  }),

  // Expire stale promotions (admin or cron)
  expireStale: adminProcedure.mutation(async ({ ctx }) => {
    const now = new Date();

    const candidates = await ctx.db.query.listingPromotions.findMany({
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
      limit: 100,
    });

    if (candidates.length === 0) {
      return {
        processed: 0,
        expired: 0,
        refunded: 0,
        refundPending: 0,
        reconciliationRequired: 0,
        failures: [],
      };
    }

    let expiredCount = 0;
    let refundCount = 0;
    let refundPendingCount = 0;
    let reconciliationRequiredCount = 0;
    const failures: Array<{ promotionId: string; error: string }> = [];
    for (const candidate of candidates) {
      try {
        const preparation = await prepareExpiredPromotionRefund(
          candidate.id,
          now,
          ctx.db,
        );
        if (!preparation) continue;
        if (preparation.expired) expiredCount++;
        const result = await reconcilePromotionRefundResult(
          preparation,
          now,
          ctx.db,
        );
        if (result.refundStatus === "refunded") {
          refundCount++;
        } else if (result.refundStatus === "refund_pending") {
          refundPendingCount++;
        } else if (result.refundStatus === "reconciliation_required") {
          reconciliationRequiredCount++;
        }
      } catch (error) {
        failures.push({
          promotionId: candidate.id,
          error:
            error instanceof Error
              ? error.message
              : "Unknown promotion expiry error",
        });
      }
    }

    return {
      processed: candidates.length,
      expired: expiredCount,
      refunded: refundCount,
      refundPending: refundPendingCount,
      reconciliationRequired: reconciliationRequiredCount,
      failures,
    };
  }),

  // Admin: Get all promotions with stats
  adminGetAll: adminProcedure
    .input(
      z.object({
        tier: z.enum(["spotlight", "featured", "premium"]).optional(),
        activeOnly: z.boolean().default(false),
        page: z.number().int().positive().default(1),
        limit: z.number().int().positive().max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const offset = (input.page - 1) * input.limit;

      const conditions = [];
      if (input.tier) {
        conditions.push(eq(listingPromotions.tier, input.tier));
      }
      if (input.activeOnly) {
        conditions.push(eq(listingPromotions.isActive, true));
        conditions.push(gt(listingPromotions.expiresAt, new Date()));
      }

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      const [items, countResult, revenueResult] = await Promise.all([
        ctx.db.query.listingPromotions.findMany({
          where: whereClause,
          with: {
            listing: {
              columns: {
                id: true,
                title: true,
                status: true,
              },
            },
            seller: {
              columns: {
                id: true,
                name: true,
                businessName: true,
              },
            },
          },
          orderBy: desc(listingPromotions.createdAt),
          limit: input.limit,
          offset,
        }),
        ctx.db
          .select({ count: sql<number>`count(*)::int` })
          .from(listingPromotions)
          .where(whereClause),
        // Revenue stats
        ctx.db
          .select({
            totalRevenue: sql<number>`coalesce(sum(${listingPromotions.pricePaid}), 0)`,
            activeCount: sql<number>`cast(count(*) filter (where ${listingPromotions.isActive} = true and ${listingPromotions.expiresAt} > now()) as integer)`,
            spotlightRevenue: sql<number>`coalesce(sum(${listingPromotions.pricePaid}) filter (where ${listingPromotions.tier} = 'spotlight'), 0)`,
            featuredRevenue: sql<number>`coalesce(sum(${listingPromotions.pricePaid}) filter (where ${listingPromotions.tier} = 'featured'), 0)`,
            premiumRevenue: sql<number>`coalesce(sum(${listingPromotions.pricePaid}) filter (where ${listingPromotions.tier} = 'premium'), 0)`,
          })
          .from(listingPromotions)
          .where(eq(listingPromotions.paymentStatus, "succeeded")),
      ]);

      const total = countResult[0]?.count ?? 0;
      const stats = revenueResult[0] ?? {
        totalRevenue: 0,
        activeCount: 0,
        spotlightRevenue: 0,
        featuredRevenue: 0,
        premiumRevenue: 0,
      };

      return {
        items,
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.ceil(total / input.limit),
        hasMore: offset + items.length < total,
        stats,
      };
    }),

  // Admin: Cancel a promotion
  adminCancel: adminProcedure
    .input(z.object({ promotionId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      let preparation;
      try {
        preparation = await prepareCancelledPromotionRefund({
          promotionId: input.promotionId,
          cancelledAt: now,
          database: ctx.db,
        });
      } catch (error) {
        if (error instanceof PromotionNotActiveError) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error.message,
            cause: error,
          });
        }
        throw error;
      }
      if (!preparation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Promotion not found",
        });
      }
      const result = await reconcilePromotionRefundResult(
        preparation,
        now,
        ctx.db,
      );

      return {
        refundAmountCents: result.refundAmountCents,
        refundAmountDollars: result.refundAmountCents / 100,
        refundStatus: result.refundStatus,
        stripeRefundId: result.stripeRefundId ?? null,
        requiresReconciliation:
          result.refundStatus === "reconciliation_required",
      };
    }),
});
