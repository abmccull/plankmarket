"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QueryErrorState } from "@/components/ui/state-panel";
import { ListingStatusBadge } from "@/components/dashboard/status-badge";
import {
  formatCurrency,
  formatSqFt,
  formatRelativeTime,
  getErrorMessage,
} from "@/lib/utils";
import {
  Plus,
  Loader2,
  Eye,
  Heart,
  ExternalLink,
  Rocket,
  FileSpreadsheet,
  Search,
  RefreshCw,
  Upload,
  Archive,
  ChevronLeft,
  ChevronRight,
  Package,
} from "lucide-react";
import { BoostModal } from "@/components/promotions/boost-modal";
import { PromotionBadge } from "@/components/promotions/promotion-badge";
import { FEATURES } from "@/lib/feature-flags";
import { toast } from "sonner";
import type { ListingStatus, PromotionTier } from "@/types";

const PAGE_SIZE = 20;

export default function SellerListingsPage() {
  const [activeTab, setActiveTab] = useState<ListingStatus | undefined>(
    undefined
  );
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [boostListing, setBoostListing] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [reconfirmingId, setReconfirmingId] = useState<string | null>(null);

  const utils = trpc.useUtils();

  const { data, isLoading, isError, isFetching, refetch } =
    trpc.listing.getMyListings.useQuery({
      status: activeTab,
      page,
      limit: PAGE_SIZE,
    });

  const publishMutation = trpc.listing.publishBulk.useMutation({
    onSuccess: async (res) => {
      await Promise.all([
        utils.listing.getMyListings.invalidate(),
        utils.listing.getSellerStats.invalidate(),
        utils.auth.getOnboardingProgress.invalidate(),
      ]);
      if (res.publishedCount > 0) {
        toast.success("Listing published and live on the marketplace.");
      } else {
        toast.error("Add at least one photo before publishing this draft.");
      }
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "Failed to publish draft listing"));
    },
    onSettled: () => {
      setPublishingId(null);
    },
  });

  const reconfirmMutation = trpc.listing.reconfirm.useMutation({
    onSuccess: async (_data, vars) => {
      await Promise.all([
        utils.listing.getMyListings.invalidate(),
        utils.listing.getById.invalidate({ id: vars.id }),
      ]);
      toast.success("Listing availability and freshness reconfirmed.");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "Failed to reconfirm listing"));
    },
    onSettled: () => {
      setReconfirmingId(null);
    },
  });

  const archiveMutation = trpc.listing.delete.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.listing.getMyListings.invalidate(),
        utils.listing.getSellerStats.invalidate(),
      ]);
      setArchiveTarget(null);
      toast.success("Listing archived.");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, "Failed to archive listing"));
    },
  });

  const handleTabChange = (value: string) => {
    setActiveTab(value === "all" ? undefined : (value as ListingStatus));
    setPage(1);
  };

  const handlePublishDraft = (listing: {
    id: string;
    media?: Array<{ id: string }>;
  }) => {
    if (!listing.media || listing.media.length === 0) {
      toast.error(
        "Add at least one photo in Edit Listing before publishing this draft."
      );
      return;
    }
    setPublishingId(listing.id);
    publishMutation.mutate({ listingIds: [listing.id] });
  };

  const handleReconfirm = (listingId: string) => {
    setReconfirmingId(listingId);
    reconfirmMutation.mutate({ id: listingId });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleItems = (data?.items ?? []).filter((item) => {
    if (!normalizedQuery) return true;
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.materialType.toLowerCase().includes(normalizedQuery)
    );
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">My Listings</h1>
          <p className="mt-1 text-muted-foreground">
            Manage your flooring inventory listings
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/seller/listings/bulk-upload">
              <FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden="true" />
              Bulk Upload
            </Link>
          </Button>
          <Button asChild>
            <Link href="/seller/listings/new">
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Create Listing
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={activeTab || "all"}
          onValueChange={handleTabChange}
          className="w-full"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="draft">Draft</TabsTrigger>
              <TabsTrigger value="sold">Sold</TabsTrigger>
              <TabsTrigger value="expired">Expired</TabsTrigger>
              <TabsTrigger value="archived">Archived</TabsTrigger>
            </TabsList>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Filter current page..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                aria-label="Filter listings by title or material"
              />
            </div>
          </div>

          <TabsContent value={activeTab || "all"} className="mt-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : isError ? (
              <QueryErrorState
                title="We couldn't load your listings"
                description="Your inventory couldn't be retrieved right now. Try again in a moment."
                onRetry={() => refetch()}
                isRetrying={isFetching}
              />
            ) : visibleItems.length === 0 ? (
              <div className="rounded-lg border bg-muted/20 py-12 text-center">
                <Package
                  className="mx-auto mb-4 h-12 w-12 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold">
                  {normalizedQuery
                    ? "No matching listings on this page"
                    : "No listings found"}
                </h2>
                <p className="mt-1 text-muted-foreground">
                  {normalizedQuery
                    ? "Try clearing your search filter or checking another tab."
                    : "Create your first listing to get started."}
                </p>
                {normalizedQuery ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => setSearchQuery("")}
                  >
                    Clear Filter
                  </Button>
                ) : (
                  <Button asChild className="mt-4">
                    <Link href="/seller/listings/new">
                      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                      Create Listing
                    </Link>
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {visibleItems.map((listing) => {
                  const isPublishing = publishingId === listing.id;
                  const isReconfirming = reconfirmingId === listing.id;

                  return (
                    <div
                      key={listing.id}
                      className="flex flex-col gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        {/* Thumbnail */}
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                          {listing.media?.[0] ? (
                            <Image
                              src={listing.media[0].url}
                              alt={listing.title}
                              width={64}
                              height={64}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package
                              className="h-6 w-6 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {/* Info */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate font-medium">
                              {listing.title}
                            </h3>
                            <ListingStatusBadge
                              status={listing.status as ListingStatus}
                            />
                            {listing.promotionTier && (
                              <PromotionBadge
                                tier={listing.promotionTier as PromotionTier}
                              />
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span>{formatSqFt(listing.totalSqFt)}</span>
                            <span>
                              {formatCurrency(listing.askPricePerSqFt)}/sq ft
                            </span>
                            <span className="flex items-center gap-1">
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              {listing.viewsCount}
                            </span>
                            <span className="flex items-center gap-1">
                              <Heart className="h-3 w-3" aria-hidden="true" />
                              {listing.watchlistCount}
                            </span>
                            <span className="text-xs">
                              {formatRelativeTime(listing.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {listing.status === "draft" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handlePublishDraft(listing)}
                            disabled={isPublishing}
                          >
                            {isPublishing ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload
                                className="mr-1.5 h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            Publish
                          </Button>
                        )}
                        {listing.status === "active" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleReconfirm(listing.id)}
                            disabled={isReconfirming}
                            title="Confirm inventory is still available and refresh freshness"
                          >
                            {isReconfirming ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw
                                className="mr-1.5 h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            Reconfirm
                          </Button>
                        )}
                        {FEATURES.PROMOTIONS_ENABLED &&
                          listing.status === "active" &&
                          !listing.promotionTier && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setBoostListing({
                                  id: listing.id,
                                  title: listing.title,
                                })
                              }
                              className="text-primary"
                            >
                              <Rocket
                                className="mr-1 h-3 w-3"
                                aria-hidden="true"
                              />
                              Boost
                            </Button>
                          )}
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/seller/listings/${listing.id}/edit`}>
                            Edit
                          </Link>
                        </Button>
                        {listing.status !== "archived" &&
                          listing.status !== "sold" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() =>
                                setArchiveTarget({
                                  id: listing.id,
                                  title: listing.title,
                                })
                              }
                              aria-label={`Archive ${listing.title}`}
                            >
                              <Archive
                                className="mr-1 h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Archive
                            </Button>
                          )}
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          aria-label={`View ${listing.title} on marketplace`}
                        >
                          <Link href={`/listings/${listing.id}`}>
                            <ExternalLink
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {data && total > 0 && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, total)} of {total} listings
                </p>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1 || isFetching}
                    >
                      <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                      Previous
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      Page {page} of {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={page >= totalPages || isFetching}
                    >
                      Next
                      <ChevronRight
                        className="ml-1 h-4 w-4"
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Archive confirmation dialog */}
      <AlertDialog
        open={!!archiveTarget}
        onOpenChange={(open) => {
          if (!open && !archiveMutation.isPending) setArchiveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this listing?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{archiveTarget?.title}&rdquo; will be removed from the live
              marketplace and moved to your Archived tab.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={archiveMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (archiveTarget) {
                  archiveMutation.mutate({ id: archiveTarget.id });
                }
              }}
            >
              {archiveMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Archive Listing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {boostListing && (
        <BoostModal
          listingId={boostListing.id}
          listingTitle={boostListing.title}
          open={!!boostListing}
          onOpenChange={(open) => {
            if (!open) setBoostListing(null);
          }}
        />
      )}
    </div>
  );
}
