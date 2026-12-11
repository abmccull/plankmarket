"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { StatsCard } from "@/components/dashboard/stats-card";
import { StripeOnboardingBanner } from "@/components/dashboard/stripe-onboarding-banner";
import { OnboardingChecklist } from "@/components/dashboard/onboarding-checklist";
import { trpc } from "@/lib/trpc/client";
import { useProStatus } from "@/hooks/use-pro-status";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/pro-badge";
import { AreaChart } from "@/components/analytics/area-chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  QueryErrorState,
  StatePanel,
  StatePanelLoading,
} from "@/components/ui/state-panel";
import {
  Package,
  Eye,
  DollarSign,
  ShoppingCart,
  ClipboardList,
  ArrowRight,
  MapPin,
  SlidersHorizontal,
  BarChart3,
  X,
  Sparkles,
} from "lucide-react";

const PRO_BANNER_STORAGE_KEY = "plankmarket_pro_banner_dismissed";
const emptySubscribe = () => () => {};

function getStoredProBannerDismissed() {
  try {
    return window.localStorage.getItem(PRO_BANNER_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export default function SellerDashboardPage() {
  const listingStatsQuery = trpc.listing.getSellerStats.useQuery();
  const orderStatsQuery = trpc.order.getSellerOrderStats.useQuery();
  const analyticsQuery = trpc.analytics.overview.useQuery({ period: "30d" });
  const recommendedRequestsQuery =
    trpc.matching.recommendedRequests.useQuery();

  const { isPro } = useProStatus();
  const storedDismissed = useSyncExternalStore(
    emptySubscribe,
    getStoredProBannerDismissed,
    () => true,
  );
  const [dismissedOverride, setDismissedOverride] = useState(false);
  const proBannerDismissed = storedDismissed || dismissedOverride;

  const handleDismissProBanner = () => {
    try {
      window.localStorage.setItem(PRO_BANNER_STORAGE_KEY, "true");
    } catch {
      // Ignore storage errors
    }
    setDismissedOverride(true);
  };

  const isPrimaryLoading =
    listingStatsQuery.isLoading || orderStatsQuery.isLoading;
  const hasPrimaryError =
    !isPrimaryLoading &&
    (listingStatsQuery.isError ||
      !listingStatsQuery.data ||
      orderStatsQuery.isError ||
      !orderStatsQuery.data);

  const listingStats = listingStatsQuery.data ?? [];
  const orderStats = orderStatsQuery.data ?? [];
  const analyticsData = analyticsQuery.data;
  const recommendedRequestsData = recommendedRequestsQuery.data;
  const recommendedRequests = recommendedRequestsData?.items ?? [];
  const sellerPrefsIncomplete =
    recommendedRequestsData?.prefsIncomplete ?? false;

  const activeListings =
    listingStats.find((s) => s.status === "active")?.count ?? 0;
  const totalViews =
    listingStats.reduce((sum, s) => sum + s.totalViews, 0) ?? 0;
  const totalRevenue =
    orderStats.reduce((sum, s) => sum + s.totalRevenue, 0) ?? 0;
  const pendingOrders =
    orderStats.find((s) => s.status === "pending")?.count ?? 0;

  const moneySummary = orderStats.reduce(
    (sum, row) => ({
      refunds: sum.refunds + (row.buyerRefunds ?? 0),
      transfers: sum.transfers + (row.netTransfers ?? 0),
      awaitingTransfer: sum.awaitingTransfer + (row.awaitingTransfer ?? 0),
      awaitingPayment: sum.awaitingPayment + (row.awaitingPayment ?? 0),
    }),
    { refunds: 0, transfers: 0, awaitingTransfer: 0, awaitingPayment: 0 },
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl">Seller Dashboard</h1>
        <p className="mt-1 text-muted-foreground">
          Overview of your listings, orders, and performance
        </p>
      </div>

      <StripeOnboardingBanner />

      <OnboardingChecklist variant="seller" />

      {isPrimaryLoading ? (
        <StatePanelLoading label="Loading your seller dashboard" rows={4} />
      ) : hasPrimaryError ? (
        <QueryErrorState
          title="We couldn't load your seller dashboard"
          description="Listing and order totals are unchanged. Check your connection and try loading the dashboard again."
          onRetry={() =>
            void Promise.all([
              listingStatsQuery.refetch(),
              orderStatsQuery.refetch(),
            ])
          }
          isRetrying={listingStatsQuery.isFetching || orderStatsQuery.isFetching}
          secondaryAction={{ label: "Manage listings", href: "/seller/listings" }}
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatsCard
              title="Active Listings"
              value={formatNumber(activeListings)}
              icon={Package}
              accentColor="primary"
            />
            <StatsCard
              title="Total Views"
              value={formatNumber(totalViews)}
              icon={Eye}
              accentColor="accent"
            />
            <StatsCard
              title="Paid seller proceeds (all time)"
              value={formatCurrency(totalRevenue)}
              icon={DollarSign}
              accentColor="secondary"
            />
            <StatsCard
              title="Pending Orders"
              value={formatNumber(pendingOrders)}
              icon={ShoppingCart}
              accentColor="warning"
            />
          </div>

          <Card aria-label="All-time seller financial totals">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">
                    All-Time Financial Breakdown
                  </CardTitle>
                  <CardDescription className="mt-1">
                    All-time local order records. Proceeds exclude unpaid and
                    cancelled orders and reflect recorded refunds. Transfers are
                    to your seller account, not confirmation of bank settlement.
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/seller/payments">
                    Payments &amp; payouts
                    <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    Buyer refunds
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {formatCurrency(moneySummary.refunds)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    Recorded net seller transfers
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {formatCurrency(moneySummary.transfers)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    Paid, awaiting seller transfer
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {formatCurrency(moneySummary.awaitingTransfer)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <dt className="text-xs text-muted-foreground">
                    Awaiting buyer payment
                  </dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums">
                    {formatCurrency(moneySummary.awaitingPayment)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {!isPro && !proBannerDismissed ? (
            <div className="relative flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-200 bg-gradient-to-r from-amber-50 to-amber-100/30 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <Sparkles
                  className="h-5 w-5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <p className="text-sm">
                  Unlock AI Agent, Market Intelligence, and unlimited listings
                  with <span className="font-semibold">PlankMarket Pro</span>{" "}
                  <ProBadge className="align-middle" /> - $29/mo
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button asChild size="sm" variant="gold">
                  <Link href="/pro">Learn More</Link>
                </Button>
                <button
                  type="button"
                  onClick={handleDismissProBanner}
                  className="rounded-md p-1 text-amber-700 transition-colors hover:bg-amber-200/60"
                  aria-label="Dismiss Pro upgrade banner"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  30-Day Revenue
                </CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/seller/analytics">
                    View detailed analytics{" "}
                    <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {analyticsQuery.isLoading ? (
                <StatePanelLoading label="Loading revenue analytics" rows={2} />
              ) : analyticsQuery.isError || !analyticsData ? (
                <QueryErrorState
                  title="We couldn't load analytics"
                  description="Your listing and order queues are still available. Open the analytics page directly or try loading this summary again."
                  onRetry={() => void analyticsQuery.refetch()}
                  isRetrying={analyticsQuery.isFetching}
                  secondaryAction={{
                    label: "Open analytics",
                    href: "/seller/analytics",
                  }}
                />
              ) : analyticsData.timeSeries.length === 0 ? (
                <StatePanel
                  icon={BarChart3}
                  title="No revenue data yet"
                  description="Once orders move through the marketplace, revenue trends will appear here."
                  tone="info"
                  primaryAction={{
                    label: "Manage listings",
                    href: "/seller/listings",
                  }}
                  className="min-h-0 px-4 py-8"
                />
              ) : (
                <AreaChart
                  data={analyticsData.timeSeries}
                  dataKey="revenue"
                  height={200}
                  formatValue={(v) => formatCurrency(v)}
                />
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border bg-card p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Listing Summary</h2>
                <Link
                  href="/seller/listings"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  View listings
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              {listingStats.length === 0 ? (
                <StatePanel
                  icon={Package}
                  title="No listings yet"
                  description="Create your first listing to start selling."
                  primaryAction={{
                    label: "Create listing",
                    href: "/seller/listings/new",
                  }}
                  secondaryAction={{
                    label: "Manage listings",
                    href: "/seller/listings",
                  }}
                  className="min-h-0 px-4 py-8"
                />
              ) : (
                <div className="space-y-3">
                  {listingStats.map((stat) => (
                    <div
                      key={stat.status}
                      className="flex items-center justify-between"
                    >
                      <span className="text-sm capitalize text-muted-foreground">
                        {stat.status}
                      </span>
                      <span className="font-medium tabular-nums">
                        {stat.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border bg-card p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Order Summary</h2>
                <Link
                  href="/seller/orders"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  View orders
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              {orderStats.length === 0 ? (
                <StatePanel
                  icon={ShoppingCart}
                  title="No orders yet"
                  description="Orders will appear here once buyers purchase your inventory."
                  primaryAction={{
                    label: "Create listing",
                    href: "/seller/listings/new",
                  }}
                  className="min-h-0 px-4 py-8"
                />
              ) : (
                <div className="space-y-3">
                  {orderStats.map((stat) => (
                    <div
                      key={stat.status}
                      className="flex items-center justify-between"
                    >
                      <span className="text-sm capitalize text-muted-foreground">
                        {stat.status}
                      </span>
                      <div className="text-right tabular-nums">
                        <span className="font-medium">{stat.count}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({formatCurrency(stat.totalRevenue)})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border bg-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList
                  className="h-5 w-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="font-semibold">Matching Buyer Requests</h2>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/seller/request-board">
                  View all{" "}
                  <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {recommendedRequestsQuery.isLoading ? (
              <StatePanelLoading
                label="Loading matching buyer requests"
                rows={2}
              />
            ) : recommendedRequestsQuery.isError || !recommendedRequestsData ? (
              <QueryErrorState
                title="We couldn't load matching buyer requests"
                description="Your listing and order data is still available. Try loading buyer matches again or open the request board directly."
                onRetry={() => void recommendedRequestsQuery.refetch()}
                isRetrying={recommendedRequestsQuery.isFetching}
                secondaryAction={{
                  label: "Open request board",
                  href: "/seller/request-board",
                }}
              />
            ) : sellerPrefsIncomplete ? (
              <div className="flex items-start gap-3 rounded-lg bg-muted/40 p-4">
                <SlidersHorizontal
                  className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium">Set up your preferences</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Complete your seller preferences to see buyer requests that
                    match your inventory.
                  </p>
                  <Button asChild size="sm" variant="outline" className="mt-2">
                    <Link href="/preferences">Complete Preferences</Link>
                  </Button>
                </div>
              </div>
            ) : recommendedRequests.length === 0 ? (
              <StatePanel
                icon={ClipboardList}
                title="No matching buyer requests right now"
                description="Check back soon or expand your listing and preference coverage to catch more demand."
                primaryAction={{
                  label: "Open request board",
                  href: "/seller/request-board",
                }}
                secondaryAction={{
                  label: "Update preferences",
                  href: "/preferences",
                }}
                className="min-h-0 px-4 py-8"
              />
            ) : (
              <div className="space-y-3">
                {recommendedRequests.slice(0, 5).map((req) => (
                  <Link
                    key={req.id}
                    href={`/seller/request-board?request=${req.id}`}
                    className="flex items-center justify-between rounded px-2 py-2 transition-colors hover:bg-muted/30"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-medium">
                        {req.title || "Untitled Request"}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {req.materialTypes?.slice(0, 2).map((m) => (
                          <Badge key={m} variant="outline" className="text-xs">
                            {m.replace("_", " ")}
                          </Badge>
                        ))}
                        {req.destinationZip ? (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {req.destinationZip}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {req.priceMaxPerSqFt ? (
                      <span className="ml-2 shrink-0 text-sm font-medium text-primary tabular-nums">
                        Up to {formatCurrency(req.priceMaxPerSqFt)}/sq ft
                      </span>
                    ) : null}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
