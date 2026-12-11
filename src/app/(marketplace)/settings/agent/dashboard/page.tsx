"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { ProGate } from "@/components/pro-gate";
import { Sidebar } from "@/components/layout/sidebar";
import { VerificationGate } from "@/components/dashboard/verification-gate";
import { AgentSettingsNav } from "@/components/agent/agent-settings-nav";
import { QueryErrorState } from "@/components/ui/state-panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import {
  Handshake,
  CheckCircle2,
  TrendingDown,
  Search,
  Clock,
  Bot,
  MessageSquare,
  XCircle,
  Tag,
  Send,
  ArrowUpRight,
} from "lucide-react";
import type { AgentActionType } from "@/types/agent";
import {
  ACTION_TYPE_LABELS,
  ACTION_TYPE_DESCRIPTIONS,
  OFFER_ACTION_TYPES,
  MINUTES_PER_ACTION,
} from "@/types/agent";

const TIMEFRAME_OPTIONS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
] as const;

const ACTION_ICONS: Record<
  AgentActionType,
  React.ComponentType<{ className?: string }>
> = {
  offer_accepted: CheckCircle2,
  offer_countered: MessageSquare,
  offer_rejected: XCircle,
  listing_repriced: Tag,
  match_found: Search,
  auto_offer_made: Send,
};

function getActionLink(
  actionType: AgentActionType,
  relatedId: string | null | undefined,
): { href: string; label: string } | null {
  if (!relatedId) return null;
  if (
    actionType === "offer_accepted" ||
    actionType === "offer_countered" ||
    actionType === "offer_rejected" ||
    actionType === "auto_offer_made"
  ) {
    return { href: `/offers/${relatedId}`, label: "View offer" };
  }
  if (actionType === "listing_repriced" || actionType === "match_found") {
    return { href: `/listings/${relatedId}`, label: "View listing" };
  }
  return null;
}

function getActionDetailSummary(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const record = details as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof record.listingTitle === "string" && record.listingTitle.trim()) {
    parts.push(record.listingTitle.trim());
  }
  if (
    typeof record.oldPrice === "number" &&
    typeof record.newPrice === "number"
  ) {
    parts.push(
      `${formatCurrency(record.oldPrice)}/sf → ${formatCurrency(record.newPrice)}/sf`,
    );
  } else if (typeof record.offerPrice === "number") {
    parts.push(`Offer: ${formatCurrency(record.offerPrice)}/sf`);
  } else if (typeof record.counterPrice === "number") {
    parts.push(`Counter: ${formatCurrency(record.counterPrice)}/sf`);
  }
  if (typeof record.searchName === "string" && record.searchName.trim()) {
    parts.push(`Saved search: ${record.searchName.trim()}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

interface SummaryCardProps {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
}

function SummaryCard({ label, value, icon: Icon }: SummaryCardProps) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-lg bg-primary/10 p-2">
          <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardContent({
  days,
  onDaysChange,
}: {
  days: number;
  onDaysChange: (days: number) => void;
}) {
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.agent.getActivity.useQuery({ days });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <QueryErrorState
        title="We couldn't load agent activity"
        description="Your recent AI agent metrics couldn't be retrieved right now. Try again in a moment."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      />
    );
  }

  const counts = data?.counts ?? {};
  const recent = data?.recent ?? [];

  const offersHandled = OFFER_ACTION_TYPES.reduce(
    (sum, type) => sum + (counts[type] ?? 0),
    0,
  );
  const dealsFacilitated = counts["offer_accepted"] ?? 0;
  const listingsRepriced = counts["listing_repriced"] ?? 0;
  const matchesFound = counts["match_found"] ?? 0;

  const totalMinutes = Object.entries(counts).reduce((sum, [type, count]) => {
    const mins = MINUTES_PER_ACTION[type as AgentActionType] ?? 0;
    return sum + mins * count;
  }, 0);
  const timeSaved =
    totalMinutes >= 60
      ? `${Math.round(totalMinutes / 60)}h`
      : `${totalMinutes}m`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Showing activity for the last {days} days
        </p>
        <div
          role="group"
          aria-label="Activity timeframe"
          className="inline-flex rounded-lg border bg-muted/40 p-1"
        >
          {TIMEFRAME_OPTIONS.map((opt) => (
            <Button
              key={opt.days}
              type="button"
              size="sm"
              variant={days === opt.days ? "default" : "ghost"}
              aria-pressed={days === opt.days}
              onClick={() => onDaysChange(opt.days)}
              className="h-7 px-3 text-xs"
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryCard label="Offers Handled" value={offersHandled} icon={Handshake} />
        <SummaryCard label="Deals Facilitated" value={dealsFacilitated} icon={CheckCircle2} />
        <SummaryCard label="Listings Repriced" value={listingsRepriced} icon={TrendingDown} />
        <SummaryCard label="Matches Found" value={matchesFound} icon={Search} />
        <SummaryCard label="Time Saved" value={timeSaved} icon={Clock} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recent Activity</CardTitle>
          <CardDescription>
            Actions taken by your AI agent in the last {days} days.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="No agent activity yet"
              description="Once your AI agent starts working, actions will appear here."
            />
          ) : (
            <ul className="space-y-3" aria-label="Agent activity feed">
              {recent.map((action) => {
                const actionType = action.actionType as AgentActionType;
                const Icon = ACTION_ICONS[actionType] ?? Bot;
                const label = ACTION_TYPE_LABELS[actionType] ?? action.actionType;
                const description =
                  ACTION_TYPE_DESCRIPTIONS[actionType] ?? "Agent action performed";
                const detailSummary = getActionDetailSummary(action.details);
                const link = getActionLink(actionType, action.relatedId);

                return (
                  <li
                    key={action.id}
                    className="flex items-start gap-3 rounded-md border p-3"
                  >
                    <div className="mt-0.5 rounded-md bg-muted p-1.5">
                      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{label}</p>
                        {link && (
                          <Link
                            href={link.href}
                            className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
                          >
                            {link.label}
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {detailSummary ?? description}
                      </p>
                    </div>
                    <time
                      className="shrink-0 text-xs text-muted-foreground"
                      dateTime={
                        action.createdAt instanceof Date
                          ? action.createdAt.toISOString()
                          : String(action.createdAt)
                      }
                    >
                      {formatRelativeTime(action.createdAt)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AgentDashboardPage() {
  const [days, setDays] = useState(30);

  return (
    <div className="flex flex-1">
      <Sidebar />
      <div className="min-w-0 flex-1 p-6 lg:p-8">
        <VerificationGate>
          <div className="mx-auto max-w-4xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold">AI Agent Dashboard</h1>
              <p className="mt-1 text-muted-foreground">
                See what your AI agent has accomplished in the last {days} days.
              </p>
            </div>

            <AgentSettingsNav />

            <ProGate feature="AI Agent">
              <DashboardContent days={days} onDaysChange={setDays} />
            </ProGate>
          </div>
        </VerificationGate>
      </div>
    </div>
  );
}
