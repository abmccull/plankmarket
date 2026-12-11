import { inngest } from "../client";
import { db } from "@/server/db";
import { listings } from "@/server/db/schema/listings";
import { buyerRequests } from "@/server/db/schema/buyer-requests";
import { orders } from "@/server/db/schema/orders";
import { users } from "@/server/db/schema/users";
import { eq, and, lte, gte, isNotNull, sql } from "drizzle-orm";
import { sendEmailOrThrow } from "@/lib/email/delivery";
import { buildEmailIdempotencyKey } from "@/lib/email/delivery-policy";
import { env } from "@/env";
import { escapeHtml } from "@/lib/utils";

function sanitizeSubjectText(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export const listingExpiryWarning = inngest.createFunction(
  { id: "listing-expiry-warning", name: "Send Listing Expiry Warnings" },
  { cron: "0 9 * * *" }, // Daily at 9 AM
  async ({ step }) => {
    const results = await step.run("fetch-expiring-listings", async () => {
      // Find active listings from active sellers expiring in 7 days
      const sevenDaysFromNow = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000,
      );
      const eightDaysFromNow = new Date(
        Date.now() + 8 * 24 * 60 * 60 * 1000,
      );

      const expiringListings = await db
        .select({
          listingId: listings.id,
          listingTitle: listings.title,
          expiresAt: listings.expiresAt,
          sellerId: listings.sellerId,
          sellerEmail: users.email,
          sellerName: users.name,
        })
        .from(listings)
        .innerJoin(users, eq(listings.sellerId, users.id))
        .where(
          and(
            eq(listings.status, "active"),
            eq(users.active, true),
            gte(listings.expiresAt, sevenDaysFromNow),
            lte(listings.expiresAt, eightDaysFromNow),
          ),
        );

      return expiringListings;
    });

    const emailsSent = await step.run("send-warning-emails", async () => {
      let sentCount = 0;
      const failures: unknown[] = [];

      for (const listing of results) {
        try {
          await sendEmailOrThrow({
            category: "listing_expiry_warning",
            idempotencyKey: buildEmailIdempotencyKey(
              "listing_expiry_warning",
              listing.listingId,
              listing.expiresAt
                ? new Date(listing.expiresAt).toISOString()
                : null,
            ),
            message: {
              from: env.EMAIL_FROM,
              to: listing.sellerEmail,
              subject: `Your listing "${sanitizeSubjectText(listing.listingTitle)}" expires in 7 days`,
              html: `
              <p>Hi ${escapeHtml(listing.sellerName ?? "")},</p>
              <p>Your listing "<strong>${escapeHtml(listing.listingTitle)}</strong>" will expire in 7 days on ${listing.expiresAt ? new Date(listing.expiresAt).toLocaleDateString() : "soon"}.</p>
              <p>To keep your listing active:</p>
              <ul>
                <li><a href="${env.NEXT_PUBLIC_APP_URL}/seller/listings/${listing.listingId}/edit">Edit and republish your listing</a></li>
                <li>Or <a href="${env.NEXT_PUBLIC_APP_URL}/seller/listings">manage your listings</a></li>
              </ul>
              <p>If you've already sold this inventory, you can mark the listing as sold.</p>
            `,
            },
          });

          sentCount++;
        } catch (error) {
          failures.push(error);
          console.error(
            `Failed to send expiry warning for listing ${listing.listingId}:`,
            error,
          );
        }
      }

      if (failures.length > 0) {
        throw new AggregateError(
          failures,
          "One or more listing expiry warnings could not be delivered",
        );
      }

      return sentCount;
    });

    return { expiringListings: results.length, emailsSent };
  },
);

export const expireStaleEntities = inngest.createFunction(
  {
    id: "expire-stale-entities",
    name: "Expire Overdue Listings & Buyer Requests",
  },
  { cron: "0 2 * * *" }, // Daily at 2 AM UTC
  async ({ step }) => {
    const runAtIso = await step.run("capture-expiry-timestamp", async () =>
      new Date().toISOString(),
    );
    const runAt = new Date(runAtIso);

    const expiredListingsCount = await step.run(
      "expire-overdue-listings",
      async () => {
        const expired = await db
          .update(listings)
          .set({
            status: "expired",
            updatedAt: runAt,
          })
          .where(
            and(
              eq(listings.status, "active"),
              isNotNull(listings.expiresAt),
              lte(listings.expiresAt, runAt),
              sql`not exists (
                select 1
                from ${orders}
                where ${orders.listingId} = ${listings.id}
                  and ${orders.status} = 'pending'
                  and ${orders.inventoryReleasedAt} is null
              )`,
            ),
          )
          .returning({ id: listings.id });

        return expired.length;
      },
    );

    const expiredRequestsCount = await step.run(
      "expire-overdue-buyer-requests",
      async () => {
        const expired = await db
          .update(buyerRequests)
          .set({
            status: "expired",
            updatedAt: runAt,
          })
          .where(
            and(
              eq(buyerRequests.status, "open"),
              isNotNull(buyerRequests.expiresAt),
              lte(buyerRequests.expiresAt, runAt),
            ),
          )
          .returning({ id: buyerRequests.id });

        return expired.length;
      },
    );

    return {
      runAt: runAtIso,
      expiredListingsCount,
      expiredRequestsCount,
    };
  },
);

