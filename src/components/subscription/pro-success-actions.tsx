"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProBadge } from "@/components/pro-badge";
import { getDashboardPath } from "@/lib/auth/roles";
import { isPro } from "@/lib/pro";
import { useAuthStore } from "@/lib/stores/auth-store";
import { trpc } from "@/lib/trpc/client";

export function ProSuccessActions() {
  const { user, isAuthenticated } = useAuthStore();
  const dashboardHref = user ? getDashboardPath(user.role) : "/listings";

  return (
    <div className="flex flex-col gap-3 pt-2 sm:flex-row">
      <Button asChild>
        <Link href="/settings/subscription">Manage Subscription</Link>
      </Button>
      <Button asChild variant="outline">
        <Link href={isAuthenticated ? dashboardHref : "/listings"}>
          {isAuthenticated ? "Go to Dashboard" : "Browse Listings"}
        </Link>
      </Button>
    </div>
  );
}

export function ProSuccessStatus({
  unlockedFeatures,
}: {
  unlockedFeatures: readonly string[];
}) {
  const [pollingActive, setPollingActive] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setPollingActive(false), 45_000);
    return () => window.clearTimeout(timer);
  }, []);

  const statusQuery = trpc.subscription.getStatus.useQuery(undefined, {
    retry: 1,
    refetchInterval: (query) => {
      const data = query.state.data;
      const active = data
        ? isPro({
            proStatus: data.proStatus,
            proExpiresAt: data.proExpiresAt ? new Date(data.proExpiresAt) : null,
          })
        : false;
      return pollingActive && !active ? 2500 : false;
    },
  });

  const hasProAccess = statusQuery.data
    ? isPro({
        proStatus: statusQuery.data.proStatus,
        proExpiresAt: statusQuery.data.proExpiresAt
          ? new Date(statusQuery.data.proExpiresAt)
          : null,
      })
    : false;

  if (statusQuery.isLoading || (!hasProAccess && pollingActive && !statusQuery.isError)) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status" aria-live="polite">
        <Loader2 className="h-12 w-12 animate-spin text-primary" aria-hidden="true" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Confirming your Pro subscription</h1>
          <p className="text-muted-foreground">
            We&apos;re waiting for Stripe to confirm your subscription activation.
            This usually takes a few seconds.
          </p>
        </div>
      </div>
    );
  }

  if (statusQuery.isError || !hasProAccess) {
    return (
      <div className="flex flex-col items-center gap-5 text-center" role="status" aria-live="polite">
        <AlertCircle className="h-12 w-12 text-amber-600" aria-hidden="true" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Subscription confirmation pending</h1>
          <p className="text-muted-foreground">
            {statusQuery.isError
              ? "We could not check your subscription status right now. Please try again or review your subscription settings."
              : "Your checkout session has not activated Pro on your account yet. If you completed payment, check again in a moment."}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            disabled={statusQuery.isFetching}
            onClick={() => void statusQuery.refetch()}
          >
            {statusQuery.isFetching ? "Checking..." : "Check status again"}
          </Button>
          <Button asChild>
            <Link href="/settings/subscription">Subscription Settings</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/pro">Back to Pro</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
        <Check className="h-9 w-9 text-emerald-600" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold">
          Welcome to PlankMarket Pro! <ProBadge className="ml-1 align-middle" />
        </h1>
        <p className="text-muted-foreground">
          Your subscription is active. Here&apos;s what you&apos;ve unlocked:
        </p>
      </div>

      <ul className="w-full max-w-sm space-y-2 text-left" role="list">
        {unlockedFeatures.map((feature) => (
          <li key={feature} className="flex items-center gap-2 text-sm">
            <Check
              className="h-4 w-4 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <ProSuccessActions />
    </>
  );
}

