"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getDashboardPath } from "@/lib/auth/roles";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { QueryErrorState } from "@/components/ui/state-panel";
import { OfferCard } from "@/components/offers/offer-card";
import { Loader2, Handshake, ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";

type OfferStatus = "pending" | "countered" | "accepted" | "rejected" | "withdrawn" | "expired";

const PAGE_SIZE = 20;

export default function OffersPage() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<OfferStatus | "all">("all");
  const [page, setPage] = useState(1);

  const dashboardHref = user?.role ? getDashboardPath(user.role) : "/buyer";
  const isSeller = user?.role === "seller";

  const { data, isLoading, isError, isFetching, refetch } =
    trpc.offer.getMyOffers.useQuery({
      status: activeTab === "all" ? undefined : activeTab,
      page,
      limit: PAGE_SIZE,
    });

  const handleTabChange = (value: string) => {
    setActiveTab(value as OfferStatus | "all");
    setPage(1);
  };

  // Determine user role (buyer or seller) based on offers
  const getUserRole = (
    offer: NonNullable<typeof data>["offers"][0]
  ): "buyer" | "seller" => {
    return offer.buyerId === user?.id ? "buyer" : "seller";
  };

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Back to dashboard"
          >
            <Link href={dashboardHref}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Handshake className="h-6 w-6 text-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold">My Offers</h1>
          </div>
        </div>
        <p className="text-muted-foreground">
          View and manage your offer negotiations
        </p>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="countered">Countered</TabsTrigger>
          <TabsTrigger value="accepted">Accepted</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
          <TabsTrigger value="withdrawn">Withdrawn</TabsTrigger>
          <TabsTrigger value="expired">Expired</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : isError ? (
            <QueryErrorState
              title="We couldn't load your offers"
              description="Your offer negotiations couldn't be retrieved right now. Try again in a moment."
              onRetry={() => refetch()}
              isRetrying={isFetching}
            />
          ) : !data || data.offers.length === 0 ? (
            <div className="rounded-lg border bg-muted/20 py-12 text-center">
              <Handshake
                className="mx-auto mb-4 h-12 w-12 text-muted-foreground"
                aria-hidden="true"
              />
              <h2 className="text-lg font-semibold">No offers found</h2>
              <p className="mt-1 text-muted-foreground">
                {activeTab === "all"
                  ? isSeller
                    ? "You haven't received any offers on your listings yet."
                    : "You haven't made or received any offers yet."
                  : `No ${activeTab} offers at the moment.`}
              </p>
              <Button asChild className="mt-4">
                <Link href={isSeller ? "/seller/listings" : "/listings"}>
                  {isSeller ? "Manage My Listings" : "Browse Listings"}
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {data.offers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  currentUserId={user?.id || ""}
                  userRole={getUserRole(offer)}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Pagination */}
      {data && data.offers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, total)} of {total} offers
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
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || isFetching}
              >
                Next
                <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
