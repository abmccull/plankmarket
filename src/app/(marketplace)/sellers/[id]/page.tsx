import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { listings, users } from "@/server/db/schema";
import { createServerCaller } from "@/lib/trpc/server";
import { resolveRequestViewerFromHeaders } from "@/server/trpc";
import {
  getMaskedDisplayName,
  publicListingCardColumns,
  publicMediaColumns,
  publicSellerColumns,
  toPublicListingCard,
} from "@/server/security/public-data";
import { publicActiveListingWhere } from "@/server/security/listing-visibility";
import { isPro } from "@/lib/pro";
import { formatDate } from "@/lib/utils";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ListingCard } from "@/components/search/listing-card";
import { StarRating } from "@/components/shared/star-rating";
import { ReviewCard } from "@/components/shared/review-card";
import { ProBadge } from "@/components/pro-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Calendar, CheckCircle2, Package } from "lucide-react";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SellerProfilePageProps {
  params: Promise<{
    id: string;
  }>;
}

const getSellerProfileData = cache(async (sellerId: string) => {
  if (!UUID_PATTERN.test(sellerId)) {
    return null;
  }

  const sellerRow = await db.query.users.findFirst({
    where: eq(users.id, sellerId),
    columns: {
      id: true,
      role: true,
      active: true,
      verificationStatus: true,
      createdAt: true,
      proStatus: true,
      proExpiresAt: true,
    },
  });

  if (!sellerRow || !sellerRow.active) {
    return null;
  }

  const requestHeaders = new Headers(await headers());
  const [viewer, caller] = await Promise.all([
    resolveRequestViewerFromHeaders(requestHeaders, {
      allowAnonymousShortcut: true,
    }),
    createServerCaller(),
  ]);

  const [reputation, reviewsData, activeListingRows] = await Promise.all([
    caller.review.getUserReputation({ userId: sellerId }),
    caller.review.getByReviewee({
      userId: sellerId,
      page: 1,
      limit: 20,
    }),
    db.query.listings.findMany({
      where: and(
        eq(listings.sellerId, sellerId),
        publicActiveListingWhere(new Date(), viewer.user),
      ),
      columns: publicListingCardColumns,
      with: {
        seller: {
          columns: publicSellerColumns,
        },
        media: {
          columns: publicMediaColumns,
          orderBy: (media, { asc }) => [asc(media.sortOrder)],
        },
      },
      orderBy: [desc(listings.createdAt)],
      limit: 24,
    }),
  ]);

  return {
    profile: {
      id: sellerRow.id,
      role: sellerRow.role,
      verified: sellerRow.verificationStatus === "verified",
      createdAt: sellerRow.createdAt,
      hasProAccess: isPro({
        proStatus: sellerRow.proStatus,
        proExpiresAt: sellerRow.proExpiresAt,
      }),
      displayName: getMaskedDisplayName(sellerRow),
    },
    reputation,
    reviews: reviewsData.reviews,
    activeListings: activeListingRows.map(toPublicListingCard),
  };
});

export async function generateMetadata({
  params,
}: SellerProfilePageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getSellerProfileData(id);

  if (!data) {
    return {
      title: "Seller Not Found",
      description: "This seller profile is unavailable on PlankMarket.",
      robots: {
        index: false,
        follow: true,
      },
    };
  }

  const { profile, reputation, activeListings } = data;
  const ratingSummary =
    reputation.averageRating !== null
      ? `Rated ${reputation.averageRating}/5 across ${reputation.reviewCount} review${reputation.reviewCount === 1 ? "" : "s"}. `
      : "";

  return {
    title: `${profile.displayName} — Seller Profile`,
    description: `${ratingSummary}${activeListings.length} active flooring lot${activeListings.length === 1 ? "" : "s"} and verified transaction history on PlankMarket.`,
    alternates: {
      canonical: `/sellers/${profile.id}`,
    },
  };
}

export default async function SellerProfilePage({
  params,
}: SellerProfilePageProps) {
  const { id } = await params;
  const data = await getSellerProfileData(id);

  if (!data) {
    notFound();
  }

  const { profile, reputation, reviews, activeListings } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Listings", href: "/listings" },
          { label: profile.displayName },
        ]}
      />

      {/* Header Card */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h1 className="font-display text-3xl tracking-tight">
                  {profile.displayName}
                </h1>
                {profile.hasProAccess && <ProBadge />}
                {profile.verified && (
                  <Badge className="bg-green-50 text-green-700 border-green-200">
                    <CheckCircle2 className="h-3 w-3 mr-1" aria-hidden="true" />
                    Verified
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  Member since {formatDate(profile.createdAt)}
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            {reputation.averageRating !== null ? (
              <div className="flex flex-wrap items-center gap-2">
                <StarRating
                  value={reputation.averageRating}
                  readonly
                  size="md"
                />
                <span className="font-semibold">{reputation.averageRating}</span>
                <span className="text-sm text-muted-foreground">
                  ({reputation.reviewCount} review
                  {reputation.reviewCount !== 1 ? "s" : ""})
                </span>
                <span className="text-sm text-muted-foreground">
                  &middot; {reputation.completedTransactions} completed
                  transaction
                  {reputation.completedTransactions !== 1 ? "s" : ""}
                </span>
              </div>
            ) : reputation.completedTransactions > 0 ? (
              <span className="text-sm text-muted-foreground">
                New seller &middot; {reputation.completedTransactions} completed
                transaction
                {reputation.completedTransactions !== 1 ? "s" : ""}
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">
                New to PlankMarket
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-primary tabular-nums">
                {activeListings.length}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Active Listings
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-primary tabular-nums">
                {reputation.completedTransactions}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Completed Transactions
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-primary tabular-nums">
                {reputation.reviewCount}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Total Reviews
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-3xl font-bold text-primary tabular-nums">
                {reputation.averageRating ?? "N/A"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Average Rating
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Seller Listings */}
      <section aria-labelledby="seller-active-listings-heading">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h2
              id="seller-active-listings-heading"
              className="text-2xl font-bold"
            >
              Active Listings
            </h2>
            <p className="text-muted-foreground mt-1">
              Current surplus flooring inventory available from this seller
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/listings">Browse all marketplace lots</Link>
          </Button>
        </div>

        {activeListings.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {activeListings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Package
                className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40"
                aria-hidden="true"
              />
              <p className="text-muted-foreground">
                No active listings available from this seller right now.
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Reviews Section */}
      <section aria-labelledby="seller-reviews-heading">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 id="seller-reviews-heading" className="text-2xl font-bold">
              Reviews
            </h2>
            <p className="text-muted-foreground mt-1">
              What others are saying about this seller
            </p>
          </div>
        </div>
        {reviews.length > 0 ? (
          <div className="space-y-4">
            {reviews.map((review) => {
              const hasSubRatings =
                review.communicationRating != null ||
                review.accuracyRating != null ||
                review.shippingRating != null;

              return (
                <ReviewCard
                  key={review.id}
                  reviewerName={
                    review.direction === "buyer_to_seller" ? "Buyer" : "Seller"
                  }
                  date={new Date(review.createdAt)}
                  rating={review.rating}
                  title={review.title ?? undefined}
                  comment={review.comment ?? ""}
                  subRatings={
                    hasSubRatings
                      ? {
                          communication: review.communicationRating ?? undefined,
                          accuracy: review.accuracyRating ?? undefined,
                          shipping: review.shippingRating ?? undefined,
                        }
                      : undefined
                  }
                  sellerResponse={
                    review.sellerResponse
                      ? {
                          message: review.sellerResponse,
                          date: review.sellerRespondedAt
                            ? new Date(review.sellerRespondedAt)
                            : new Date(review.createdAt),
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">
                No reviews yet for this seller.
              </p>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}

