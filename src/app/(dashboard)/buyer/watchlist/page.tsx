"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { ListingCard } from "@/components/search/listing-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  QueryErrorState,
  StatePanel,
  StatePanelLoading,
} from "@/components/ui/state-panel";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Grid3X3,
  List,
  MapPin,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency, formatSqFt } from "@/lib/utils";

const PAGE_SIZE = 24;

const statusConfig = {
  delivered: { label: "Delivered", variant: "success" as const },
  shipped: { label: "Shipped", variant: "default" as const },
  order_pending: { label: "Order Pending", variant: "warning" as const },
  offer_accepted: { label: "Offer Accepted", variant: "success" as const },
  offer_pending: { label: "Offer Pending", variant: "warning" as const },
  sold: { label: "Sold", variant: "destructive" as const },
  available: { label: "Available", variant: "secondary" as const },
} as const;

export default function BuyerWatchlistPage() {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const utils = trpc.useUtils();
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.watchlist.getMyWatchlist.useQuery({
      page,
      limit: PAGE_SIZE,
    });

  const removeMutation = trpc.watchlist.remove.useMutation({
    onMutate: async ({ listingId }) => {
      await utils.watchlist.getMyWatchlist.cancel();
      const prev = utils.watchlist.getMyWatchlist.getData({
        page,
        limit: PAGE_SIZE,
      });

      utils.watchlist.getMyWatchlist.setData(
        { page, limit: PAGE_SIZE },
        (old) => {
          if (!old) return old;
          const filtered = old.items.filter((i) => i.listingId !== listingId);
          return {
            ...old,
            items: filtered,
            total: Math.max(0, old.total - 1),
          };
        },
      );

      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        utils.watchlist.getMyWatchlist.setData(
          { page, limit: PAGE_SIZE },
          context.prev,
        );
      }
      toast.error("Failed to remove from watchlist");
    },
    onSuccess: () => {
      toast.success("Removed from watchlist");
    },
    onSettled: (_data, _err, variables) => {
      void utils.watchlist.getMyWatchlist.invalidate();
      if (variables?.listingId) {
        void utils.watchlist.isWatchlisted.invalidate({
          listingId: variables.listingId,
        });
      } else {
        void utils.watchlist.isWatchlisted.invalidate();
      }
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Watchlist</h1>
          <p className="text-muted-foreground mt-1">
            Listings you are keeping an eye on
          </p>
        </div>
        {data && data.items.length > 0 && !isError ? (
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-sm text-muted-foreground">
              {data.total} {data.total === 1 ? "item" : "items"}
            </span>
            <div
              className="flex rounded-md border"
              role="group"
              aria-label="Watchlist layout"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  "h-8 w-8 rounded-r-none",
                  viewMode === "grid" && "bg-accent",
                )}
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
              >
                <Grid3X3 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  "h-8 w-8 rounded-l-none",
                  viewMode === "list" && "bg-accent",
                )}
                onClick={() => setViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <StatePanelLoading label="Loading your watchlist" rows={6} />
      ) : isError || !data ? (
        <QueryErrorState
          title="We couldn't load your watchlist"
          description="Your saved listings are still intact. Check your connection and try again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          secondaryAction={{ label: "Browse listings", href: "/listings" }}
        />
      ) : data.items.length === 0 ? (
        <StatePanel
          icon={Heart}
          title="Save promising lots for later"
          description="Use the heart on any listing to build a shortlist, compare options, and return when you are ready to contact a seller or buy."
          primaryAction={{ label: "Browse listings", href: "/listings" }}
        />
      ) : (
        <>
          {viewMode === "grid" ? (
            <div
              className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Saved listings"
            >
              {data.items.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item.listing}
                  isWatchlisted
                  onWatchlistToggle={(listingId) =>
                    removeMutation.mutate({ listingId })
                  }
                  statusBadge={statusConfig[item.buyerStatus]}
                />
              ))}
            </div>
          ) : (
            <ul className="space-y-3" aria-label="Saved listings">
              {data.items.map((item) => {
                const badge = statusConfig[item.buyerStatus];
                const href = `/listings/${item.listing.slug ?? item.listing.id}`;
                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center"
                  >
                    <Link
                      href={href}
                      className="relative h-24 w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:h-20 sm:w-28 flex items-center justify-center"
                    >
                      {item.listing.media?.[0]?.url ? (
                        <Image
                          src={item.listing.media[0].url}
                          alt={item.listing.title}
                          fill
                          sizes="(max-width: 640px) 100vw, 112px"
                          className="object-cover"
                        />
                      ) : (
                        <Package
                          className="h-6 w-6 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={href}
                          className="font-semibold hover:text-primary transition-colors truncate"
                        >
                          {item.listing.title}
                        </Link>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="capitalize">
                          {item.listing.materialType.replace(/_/g, " ")}
                        </span>
                        <span>{formatSqFt(item.listing.totalSqFt)}</span>
                        {(item.listing.locationCity ||
                          item.listing.locationState) && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {[
                              item.listing.locationCity,
                              item.listing.locationState,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="font-semibold text-primary">
                          {formatCurrency(item.listing.askPricePerSqFt)}/sq ft
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatCurrency(
                            item.listing.askPricePerSqFt *
                              item.listing.totalSqFt,
                          )}{" "}
                          lot
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() =>
                          removeMutation.mutate({ listingId: item.listingId })
                        }
                        aria-label={`Remove ${item.listing.title} from watchlist`}
                      >
                        <Heart className="mr-1.5 h-3.5 w-3.5 fill-current" />
                        Remove
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t pt-4">
              <p className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages} ({data.total} items)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || isFetching}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!data.hasMore || isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

