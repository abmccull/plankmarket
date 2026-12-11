"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QueryErrorState } from "@/components/ui/state-panel";
import { trpc } from "@/lib/trpc/client";
import { getErrorMessage } from "@/lib/utils";

function dateLabel(value: Date | string | null) {
  if (!value) return "Never";
  return new Date(value).toLocaleString();
}

const reasonLabels: Record<string, string> = {
  unbound_item: "Unbound feed item",
  binding_conflict: "Conflicting listing mapping",
  listing_not_owned: "Listing unavailable",
  active_reservation: "Active order reservation",
  stale_observation: "Out-of-order observation",
  invalid_observation_time: "Invalid future observation",
};

interface PendingSourceStatusChange {
  sourceId: string;
  sourceName: string;
  sellerLabel: string;
  nextStatus: "active" | "paused" | "revoked";
}

export default function AdminInventoryOperationsPage() {
  const utils = trpc.useUtils();
  const overviewQuery = trpc.inventoryIntegration.adminOverview.useQuery(
    undefined,
    {
      refetchInterval: 60_000,
    },
  );

  const [pendingAction, setPendingAction] =
    useState<PendingSourceStatusChange | null>(null);
  const [actionReason, setActionReason] = useState("");

  const setSourceStatusMutation =
    trpc.inventoryIntegration.adminSetSourceStatus.useMutation({
      onSuccess: (_result, variables) => {
        toast.success(`Inventory source marked ${variables.status}.`);
        setPendingAction(null);
        setActionReason("");
        void utils.inventoryIntegration.adminOverview.invalidate();
      },
      onError: (err) => {
        toast.error(getErrorMessage(err));
      },
    });

  if (overviewQuery.isLoading) {
    return (
      <div className="flex min-h-80 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <Database className="h-7 w-7 text-primary" />
            <h1 className="text-3xl font-bold">Inventory operations</h1>
          </div>
          <p className="mt-1 text-muted-foreground">
            Source freshness, feed failures, and stock discrepancies.
          </p>
        </div>
        <QueryErrorState
          title="Inventory operations unavailable"
          description="We could not load seller inventory feed status or mismatch records. Retry to inspect live feed health."
          onRetry={() => void overviewQuery.refetch()}
          isRetrying={overviewQuery.isFetching}
        />
      </div>
    );
  }

  const data = overviewQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Database className="h-7 w-7 text-primary" />
          <h1 className="text-3xl font-bold">Inventory operations</h1>
        </div>
        <p className="mt-1 text-muted-foreground">
          Source freshness, feed failures, operator kill-switches, and stock
          discrepancies that were intentionally kept out of live marketplace
          inventory.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["All sources", data.totals.sources],
          ["Active", data.totals.activeSources],
          ["Stale", data.totals.staleSources],
          ["Open mismatches", data.totals.openMismatches],
          ["Recent failures", data.totals.recentFailures],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-5">
              <div className="text-2xl font-bold">{value}</div>
              <div className="text-sm text-muted-foreground">{label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Open inventory mismatches
          </CardTitle>
          <CardDescription>
            Each item also opens or refreshes a durable data-integrity case in
            the main reconciliation queue.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.openMismatches.length ? (
            data.openMismatches.map((mismatch) => (
              <div key={mismatch.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">
                      {mismatch.sellerName ?? "Seller"} ·{" "}
                      {mismatch.externalItemId}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {mismatch.sourceName} ·{" "}
                      {mismatch.listingTitle ?? "No listing mapped"}
                    </div>
                  </div>
                  <Badge variant="warning">
                    {reasonLabels[mismatch.reason] ?? mismatch.reason}
                  </Badge>
                </div>
                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <span className="text-muted-foreground">Feed: </span>
                    {mismatch.reportedQuantity.toLocaleString()} sq ft
                  </div>
                  <div>
                    <span className="text-muted-foreground">Marketplace: </span>
                    {mismatch.marketplaceQuantity == null
                      ? "—"
                      : `${mismatch.marketplaceQuantity.toLocaleString()} sq ft`}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Reserved: </span>
                    {mismatch.reservedQuantity.toLocaleString()} sq ft
                  </div>
                  <div>
                    <span className="text-muted-foreground">Detected: </span>
                    {dateLabel(mismatch.detectedAt)}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="flex items-center gap-2 rounded-md bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
              No inventory mismatches are waiting for review.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Source freshness &amp; controls</CardTitle>
            <CardDescription>
              Pause misbehaving feeds immediately or re-enable paused feeds.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.sources.length ? (
              data.sources.map((source) => {
                const sellerLabel = source.sellerName ?? source.sellerEmail;
                return (
                  <div
                    key={source.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {sellerLabel} · {source.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Last good sync:{" "}
                        {dateLabel(source.lastSuccessfulIngestAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          source.status !== "active"
                            ? "secondary"
                            : source.stale
                              ? "warning"
                              : "success"
                        }
                      >
                        {source.status === "active" && source.stale
                          ? "stale"
                          : source.status}
                      </Badge>
                      {source.status === "active" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setActionReason("");
                            setPendingAction({
                              sourceId: source.id,
                              sourceName: source.name,
                              sellerLabel,
                              nextStatus: "paused",
                            });
                          }}
                        >
                          <PauseCircle className="mr-1.5 h-3.5 w-3.5" />
                          Pause
                        </Button>
                      )}
                      {source.status === "paused" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setActionReason("");
                            setPendingAction({
                              sourceId: source.id,
                              sourceName: source.name,
                              sellerLabel,
                              nextStatus: "active",
                            });
                          }}
                        >
                          <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                          Activate
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground">
                No seller sources configured.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RefreshCw className="h-5 w-5" />
              Recent failed runs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.batchFailures.length ? (
              data.batchFailures.map((batch) => (
                <div
                  key={batch.id}
                  className="flex items-center justify-between gap-3 border-b py-3 last:border-0"
                >
                  <div>
                    <div className="font-medium">{batch.sourceName}</div>
                    <div className="text-xs text-muted-foreground">
                      {batch.itemCount} items · {dateLabel(batch.startedAt)}
                    </div>
                  </div>
                  <Badge variant="destructive">
                    {batch.errorCode ?? "UnknownError"}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                No failed inventory runs.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirm source status change */}
      <AlertDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
            setActionReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingAction?.nextStatus === "paused"
                ? "Pause seller inventory feed?"
                : "Activate seller inventory feed?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.nextStatus === "paused"
                ? `Pausing "${pendingAction.sourceName}" (${pendingAction.sellerLabel}) immediately blocks further ERP ingestion requests until re-activated. This action is audited.`
                : `Re-activating "${pendingAction?.sourceName}" (${pendingAction?.sellerLabel}) allows authenticated ERP inventory pushes to resume. This action is audited.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="sourceStatusReason">Operational note (optional)</Label>
            <Textarea
              id="sourceStatusReason"
              placeholder="Document why this feed is being paused or reactivated..."
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={setSourceStatusMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!pendingAction) return;
                const trimmedReason = actionReason.trim();
                setSourceStatusMutation.mutate({
                  sourceId: pendingAction.sourceId,
                  status: pendingAction.nextStatus,
                  ...(trimmedReason.length >= 3
                    ? { reason: trimmedReason }
                    : {}),
                });
              }}
              className={
                pendingAction?.nextStatus === "paused"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
            >
              {setSourceStatusMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {pendingAction?.nextStatus === "paused"
                ? "Pause Feed"
                : "Activate Feed"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
