"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  FileWarning,
  Loader2,
  MessageSquare,
  Paperclip,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { trpc } from "@/lib/trpc/client";
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
} from "@/lib/utils";

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  under_review: "Under review",
  resolved_buyer: "Resolved for buyer",
  resolved_seller: "Resolved for seller",
  closed: "Closed",
};

type DisputeStatus =
  | "open"
  | "under_review"
  | "resolved_buyer"
  | "resolved_seller"
  | "closed";

interface DisputeRow {
  refundEligibility: {
    canRefund: boolean;
    canPartialRefund: boolean;
    remainingCents: number;
    reason: string | null;
  };
  id: string;
  reason: string;
  reasonCode: string;
  status: DisputeStatus;
  reportedLate: boolean;
  reportingDeadlineAt: Date | string | null;
  createdAt: Date | string;
  evidence: Array<{ id: string; evidenceType: string }>;
  reconciliationCases: Array<{
    id: string;
    status: string;
    severity: string;
  }>;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    totalPrice: number;
    refundedAmount: number | null;
    paymentStatus: string | null;
    escrowStatus: string;
  };
  initiator: {
    id: string;
    name: string;
    businessName: string | null;
  };
}

function DisputeStatusBadge({ status }: { status: string }) {
  const variant =
    status === "open"
      ? "destructive"
      : status === "under_review"
        ? "warning"
        : status === "resolved_buyer" || status === "resolved_seller"
          ? "success"
          : "secondary";
  return (
    <Badge
      variant={
        variant as
          | "default"
          | "destructive"
          | "secondary"
          | "outline"
      }
    >
      {STATUS_LABELS[status] || status}
    </Badge>
  );
}

export default function AdminDisputesPage() {
  const utils = trpc.useUtils();
  const [statusFilter, setStatusFilter] = useState<DisputeStatus | "all">(
    "all",
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;

  const [selectedDispute, setSelectedDispute] =
    useState<DisputeRow | null>(null);
  const [resolution, setResolution] = useState("");
  const [outcome, setOutcome] = useState<
    "resolved_buyer" | "resolved_seller" | "closed" | ""
  >("");
  const [refundDollars, setRefundDollars] = useState("");
  const [confirmPartialSettlement, setConfirmPartialSettlement] =
    useState(false);
  const [confirmResolveOpen, setConfirmResolveOpen] = useState(false);

  const disputesQuery = trpc.dispute.getAllDisputes.useQuery({
    page,
    limit,
    status: statusFilter === "all" ? undefined : statusFilter,
  });
  const detailQuery = trpc.dispute.getDispute.useQuery(
    { disputeId: selectedDispute?.id ?? "00000000-0000-4000-8000-000000000000" },
    { enabled: Boolean(selectedDispute) },
  );
  const resolveMutation = trpc.dispute.resolve.useMutation({
    onSuccess: async (result) => {
      toast.success(
        result.payoutRequeued
          ? "Claim resolved and seller payout requeued."
          : "Claim resolved successfully.",
      );
      await Promise.all([
        utils.dispute.getAllDisputes.invalidate(),
        utils.dispute.getDispute.invalidate(),
        utils.reconciliation.list.invalidate(),
      ]);
      setConfirmResolveOpen(false);
      closeReview();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const remainingRefundCents = useMemo(() => {
    if (!selectedDispute) return 0;
    return Math.max(
      0,
      Math.round(
        (selectedDispute.order.totalPrice -
          Number(selectedDispute.order.refundedAmount ?? 0)) *
          100,
      ),
    );
  }, [selectedDispute]);

  function openReview(dispute: DisputeRow) {
    setSelectedDispute(dispute);
    setOutcome("");
    setResolution("");
    setConfirmPartialSettlement(false);
    const remaining = Math.max(
      0,
      Math.round(
        (dispute.order.totalPrice -
          Number(dispute.order.refundedAmount ?? 0)) *
          100,
      ),
    );
    setRefundDollars((remaining / 100).toFixed(2));
  }

  function closeReview() {
    setSelectedDispute(null);
    setOutcome("");
    setResolution("");
    setRefundDollars("");
    setConfirmPartialSettlement(false);
    setConfirmResolveOpen(false);
  }

  const filteredDisputes = useMemo(() => {
    const items = (disputesQuery.data?.disputes ?? []) as DisputeRow[];
    const needle = searchTerm.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.order.orderNumber.toLowerCase().includes(needle) ||
        item.reason.toLowerCase().includes(needle) ||
        (item.initiator.businessName || item.initiator.name)
          .toLowerCase()
          .includes(needle),
    );
  }, [disputesQuery.data?.disputes, searchTerm]);

  const columns: ColumnDef<DisputeRow>[] = [
    {
      id: "orderNumber",
      accessorFn: (row) => row.order.orderNumber,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Order" />
      ),
      cell: ({ row }) => (
        <Link
          className="font-mono text-sm text-primary underline"
          href={`/admin/orders?order=${row.original.order.id}`}
        >
          {row.original.order.orderNumber}
        </Link>
      ),
    },
    {
      accessorKey: "reason",
      header: "Claim",
      cell: ({ row }) => (
        <div className="max-w-[240px]">
          <p className="truncate text-sm font-medium">{row.original.reason}</p>
          <p className="text-xs text-muted-foreground">
            {row.original.evidence.length} evidence item
            {row.original.evidence.length === 1 ? "" : "s"}
            {row.original.reportedLate ? " · Late override" : ""}
          </p>
        </div>
      ),
    },
    {
      id: "initiator",
      accessorFn: (row) => row.initiator.businessName || row.initiator.name,
      header: "Buyer",
      cell: ({ row }) =>
        row.original.initiator.businessName || row.original.initiator.name,
    },
    {
      id: "orderTotal",
      accessorFn: (row) => row.order.totalPrice,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Order amount" />
      ),
      cell: ({ row }) => (
        <div className="text-right">
          <p>{formatCurrency(row.original.order.totalPrice)}</p>
          {Number(row.original.order.refundedAmount ?? 0) > 0 && (
            <p className="text-xs text-muted-foreground">
              {formatCurrency(row.original.order.refundedAmount ?? 0)} refunded
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <div className="space-y-1">
          <DisputeStatusBadge status={row.original.status} />
          {row.original.reconciliationCases.length > 0 && (
            <Link
              href="/admin/reconciliation"
              className="block w-fit hover:opacity-90"
            >
              <Badge variant="destructive" className="cursor-pointer underline">
                Ops case open
              </Badge>
            </Link>
          )}
        </div>
      ),
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Reported" />
      ),
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => openReview(row.original)}
        >
          Review
        </Button>
      ),
    },
  ];

  const detail = detailQuery.data;
  const refundCents = Math.round(Number(refundDollars || 0) * 100);
  const isPartial =
    outcome === "resolved_buyer" &&
    refundCents > 0 &&
    refundCents < remainingRefundCents;
  const canResolve =
    selectedDispute &&
    !["resolved_buyer", "resolved_seller", "closed"].includes(
      selectedDispute.status,
    );
  const isMoneyMovingOutcome =
    outcome === "resolved_buyer" || outcome === "resolved_seller";

  const isResolveDisabled =
    !outcome ||
    resolution.trim().length < 10 ||
    resolveMutation.isPending ||
    (outcome === "resolved_buyer" &&
      (!selectedDispute?.refundEligibility.canRefund ||
        (isPartial && !selectedDispute?.refundEligibility.canPartialRefund) ||
        refundCents <= 0 ||
        refundCents > remainingRefundCents ||
        (isPartial && !confirmPartialSettlement)));

  function submitResolution() {
    if (!selectedDispute || !outcome) return;
    if (
      outcome === "resolved_buyer" &&
      (!selectedDispute.refundEligibility.canRefund ||
        (isPartial && !selectedDispute.refundEligibility.canPartialRefund))
    ) {
      return;
    }
    resolveMutation.mutate({
      disputeId: selectedDispute.id,
      resolution: resolution.trim(),
      outcome,
      ...(outcome === "resolved_buyer"
        ? {
            refundAmountCents: refundCents,
            ...(isPartial
              ? { confirmPartialSettlement: true as const }
              : {}),
          }
        : {}),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Claims and disputes</h1>
          <p className="mt-1 text-muted-foreground">
            Review delivery evidence, conversation timeline, payment state, and
            final settlement from one record.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-60 space-y-1">
            <Label htmlFor="claimSearch">Filter loaded claims</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="claimSearch"
                placeholder="Order #, buyer, or reason..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <div className="w-52 space-y-1">
            <Label htmlFor="claimStatusFilter">Status</Label>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as DisputeStatus | "all");
                setPage(1);
              }}
            >
              <SelectTrigger id="claimStatusFilter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All claims</SelectItem>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(searchTerm || statusFilter !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("all");
                setPage(1);
              }}
            >
              <X className="mr-1 h-4 w-4" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {disputesQuery.isLoading ? (
        <StatePanelLoading label="Loading disputes" rows={5} />
      ) : disputesQuery.isError ? (
        <QueryErrorState
          title="Claims and disputes unavailable"
          description="We could not load dispute records. Try again to reload."
          onRetry={() => void disputesQuery.refetch()}
          isRetrying={disputesQuery.isFetching}
        />
      ) : disputesQuery.data && filteredDisputes.length > 0 ? (
        <DataTable
          columns={columns}
          data={filteredDisputes}
          serverPagination={{
            page: disputesQuery.data.page,
            totalPages: disputesQuery.data.totalPages,
            total: disputesQuery.data.total,
            limit: disputesQuery.data.limit,
            itemLabel: "claims",
            onPageChange: setPage,
          }}
        />
      ) : (
        <div className="rounded-lg border py-12 text-center">
          <FileWarning className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-muted-foreground">
            No claims match these filters.
          </p>
        </div>
      )}

      <Dialog
        open={Boolean(selectedDispute)}
        onOpenChange={(open) => !open && closeReview()}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Claim for order {selectedDispute?.order.orderNumber}
            </DialogTitle>
            <DialogDescription>
              Review the buyer report, carrier documents, uploaded evidence,
              dispute messages, prior refunds, and any operational exception
              before resolving.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : detailQuery.isError ? (
            <QueryErrorState
              title="Claim detail unavailable"
              description="We could not load the full dispute record."
              onRetry={() => void detailQuery.refetch()}
              isRetrying={detailQuery.isFetching}
            />
          ) : detail ? (
            <div className="space-y-5 py-2">
              <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Issue
                  </p>
                  <p className="font-medium">{detail.reason}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Claim window
                  </p>
                  <p className="text-sm">
                    {detail.reportedLate ? "Admin late override" : "On time"}
                    {detail.reportingDeadlineAt
                      ? ` · deadline ${formatDate(detail.reportingDeadlineAt)}`
                      : ""}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs uppercase text-muted-foreground">
                    Buyer description
                  </p>
                  <p className="whitespace-pre-wrap text-sm">
                    {detail.description}
                  </p>
                </div>
                {detail.reasonCode === "freight_damage" && (
                  <>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">
                        Visible at delivery
                      </p>
                      <p className="text-sm">
                        {detail.damageVisibleAtDelivery ? "Yes" : "No"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">
                        Noted on BOL
                      </p>
                      <p className="text-sm">
                        {detail.bolDamageNoted ? "Yes" : "No"}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div>
                <h3 className="mb-2 font-semibold">
                  Evidence ({detail.evidence.length})
                </h3>
                {detail.evidence.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {detail.evidence.map((item) => (
                      <a
                        key={item.id}
                        href={`/api/disputes/evidence/${item.media.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-md border p-3 text-sm hover:bg-muted"
                      >
                        <Paperclip className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 truncate">
                          {item.media.fileName || item.evidenceType}
                        </span>
                        <Badge variant="outline" className="ml-auto">
                          {item.evidenceType.replaceAll("_", " ")}
                        </Badge>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No evidence attachments uploaded.
                  </p>
                )}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-2 font-semibold">
                  <MessageSquare className="h-4 w-4" />
                  Claim Messages ({detail.messages.length})
                </h3>
                {detail.messages.length > 0 ? (
                  <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border p-3">
                    {detail.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-md bg-muted/40 p-3 text-sm space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-foreground">
                              {msg.sender?.name ?? "Participant"}
                            </span>
                            {msg.sender?.role && (
                              <Badge
                                variant="outline"
                                className="text-[10px] capitalize"
                              >
                                {msg.sender.role}
                              </Badge>
                            )}
                          </div>
                          <span>{formatDate(msg.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.message}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No messages posted on this claim yet.
                  </p>
                )}
              </div>

              <Separator />

              {canResolve && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Outcome</Label>
                    <Select
                      value={outcome}
                      onValueChange={(value) =>
                        setOutcome(
                          value as
                            | "resolved_buyer"
                            | "resolved_seller"
                            | "closed",
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a final outcome" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          value="resolved_buyer"
                          disabled={!selectedDispute?.refundEligibility.canRefund}
                        >
                          Buyer remedy — refund and close
                        </SelectItem>
                        <SelectItem value="resolved_seller">
                          Seller favor — close and recheck payout
                        </SelectItem>
                        <SelectItem value="closed">
                          Administrative closure — no money movement
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {outcome === "resolved_buyer" && (
                    <div className="space-y-3 rounded-md border p-4">
                      <div className="space-y-2">
                        <Label htmlFor="claimRefundAmount">
                          Final refund amount
                        </Label>
                        <Input
                          id="claimRefundAmount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={(remainingRefundCents / 100).toFixed(2)}
                          readOnly={
                            !selectedDispute?.refundEligibility.canPartialRefund
                          }
                          value={refundDollars}
                          onChange={(event) =>
                            setRefundDollars(event.target.value)
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          Remaining refundable balance:{" "}
                          {formatCurrency(remainingRefundCents / 100)}.
                        </p>
                      </div>
                      {selectedDispute?.refundEligibility.reason && (
                        <p
                          role="status"
                          className="text-sm text-muted-foreground"
                        >
                          {selectedDispute.refundEligibility.reason}
                        </p>
                      )}
                      {isPartial &&
                        selectedDispute?.refundEligibility.canPartialRefund && (
                          <div className="flex items-center justify-between gap-4 rounded-md bg-amber-50 p-3 dark:bg-amber-950/30">
                            <div>
                              <Label htmlFor="confirmPartial">
                                Confirm final partial settlement
                              </Label>
                              <p className="text-xs text-muted-foreground">
                                The claim will close even though part of the
                                order remains paid.
                              </p>
                            </div>
                            <Switch
                              id="confirmPartial"
                              checked={confirmPartialSettlement}
                              onCheckedChange={setConfirmPartialSettlement}
                            />
                          </div>
                        )}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="claimResolution">
                      Resolution and evidence considered
                    </Label>
                    <Textarea
                      id="claimResolution"
                      value={resolution}
                      onChange={(event) => setResolution(event.target.value)}
                      rows={5}
                      maxLength={5000}
                      placeholder="Document the evidence reviewed, decision, money movement, carrier responsibility, and follow-up."
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="py-8 text-sm text-destructive">
              Claim detail could not be loaded.
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeReview}>
              Close
            </Button>
            {canResolve && (
              <Button
                disabled={isResolveDisabled}
                onClick={() => {
                  if (isMoneyMovingOutcome) {
                    setConfirmResolveOpen(true);
                  } else {
                    submitResolution();
                  }
                }}
              >
                {resolveMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Resolve claim
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Money-moving dispute resolution confirmation */}
      <AlertDialog
        open={confirmResolveOpen}
        onOpenChange={setConfirmResolveOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm final claim settlement</AlertDialogTitle>
            <AlertDialogDescription>
              {outcome === "resolved_buyer"
                ? `This will issue a Stripe refund of ${formatCurrency(refundCents / 100)} to the buyer for order ${selectedDispute?.order.orderNumber} and close the dispute. This action moves funds and cannot be undone.`
                : `This will close the dispute for order ${selectedDispute?.order.orderNumber} in favor of the seller and recheck seller Connect payout release.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={resolveMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                submitResolution();
              }}
              className={
                outcome === "resolved_buyer"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
            >
              {resolveMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm &amp; Settle
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
