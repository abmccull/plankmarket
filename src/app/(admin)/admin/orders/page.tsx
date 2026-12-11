"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { OrderStatusBadge } from "@/components/dashboard/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { toast } from "sonner";
import {
  Loader2,
  MoreHorizontal,
  XCircle,
  RotateCcw,
  Eye,
  Search,
  X,
} from "lucide-react";
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import type { OrderStatus } from "@/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatPaymentStatusLabel(paymentStatus: string | null): string {
  switch (paymentStatus) {
    case "refund_pending":
      return "Refund Pending";
    case "partially_refunded":
      return "Partially Refunded";
    case "reconciliation_required":
      return "Needs Reconciliation";
    case "succeeded":
      return "Paid";
    default:
      return paymentStatus ?? "Unknown";
  }
}

interface OrderRow {
  id: string;
  orderNumber: string;
  buyer: {
    name: string;
    businessName: string | null;
  };
  seller: {
    name: string;
    businessName: string | null;
  };
  totalPrice: number;
  refundedAmount: number | null;
  paymentStatus: string | null;
  escrowStatus: string;
  stripePaymentIntentId: string | null;
  stripeTransferId: string | null;
  status: OrderStatus;
  createdAt: Date | string;
}

const NON_CANCELLABLE_STATUSES: OrderStatus[] = [
  "cancelled",
  "refunded",
  "shipped",
  "delivered",
];

function getRemainingRefundCents(order: {
  totalPrice: number;
  refundedAmount?: number | null;
}): number {
  return Math.max(
    0,
    Math.round(
      (Number(order.totalPrice) - Number(order.refundedAmount ?? 0)) * 100,
    ),
  );
}

function AdminOrdersContent({
  initialOrderParam,
}: {
  initialOrderParam: string;
}) {
  const deepLinkOrderId = UUID_REGEX.test(initialOrderParam)
    ? initialOrderParam
    : null;

  const [searchInput, setSearchInput] = useState(
    initialOrderParam && !deepLinkOrderId ? initialOrderParam : "",
  );
  const [debouncedSearch, setDebouncedSearch] = useState(
    initialOrderParam && !deepLinkOrderId ? initialOrderParam : "",
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 25;

  const [detailOrderId, setDetailOrderId] = useState<string | null>(
    deepLinkOrderId,
  );
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [refundDialogOpen, setRefundDialogOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundDollars, setRefundDollars] = useState<string>("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const ordersQuery = trpc.admin.getOrders.useQuery({
    orderNumber: debouncedSearch || undefined,
    status: statusFilter === "all" ? undefined : (statusFilter as OrderStatus),
    page,
    limit,
  });

  const detailQuery = trpc.admin.getOrderDetail.useQuery(
    { orderId: detailOrderId ?? "00000000-0000-4000-8000-000000000000" },
    { enabled: Boolean(detailOrderId) },
  );

  const utils = trpc.useUtils();

  const forceCancelMutation = trpc.admin.forceCancelOrder.useMutation({
    onSuccess: (data) => {
      if (data.refundState === "refund_pending") {
        toast.success("Order cancelled. Refund is pending Stripe confirmation.");
      } else if (data.refundState === "reconciliation_required") {
        toast.error("Order cancelled, but the refund needs manual reconciliation.");
      } else {
        toast.success("Order force-cancelled successfully");
      }
      void utils.admin.getOrders.invalidate();
      if (detailOrderId) {
        void utils.admin.getOrderDetail.invalidate({ orderId: detailOrderId });
      }
      setCancelDialogOpen(false);
      setCancelReason("");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const refundMutation = trpc.admin.refundOrder.useMutation({
    onSuccess: (data) => {
      if (data.refundState === "refund_pending") {
        toast.success(
          `Refund of $${data.amountRefunded.toFixed(2)} is pending Stripe confirmation`,
        );
      } else if (data.refundState === "reconciliation_required") {
        toast.error(
          `Refund of $${data.amountRefunded.toFixed(2)} requires manual reconciliation`,
        );
      } else {
        toast.success(`Refund of $${data.amountRefunded.toFixed(2)} processed`);
      }
      void utils.admin.getOrders.invalidate();
      if (detailOrderId) {
        void utils.admin.getOrderDetail.invalidate({ orderId: detailOrderId });
      }
      setRefundDialogOpen(false);
      setRefundReason("");
      setRefundDollars("");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const remainingRefundCents = useMemo(
    () => (selectedOrder ? getRemainingRefundCents(selectedOrder) : 0),
    [selectedOrder],
  );

  const parsedRefundCents = useMemo(() => {
    const trimmed = refundDollars.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) return null;
    const cents = Math.round(numeric * 100);
    return cents > 0 ? cents : null;
  }, [refundDollars]);

  const refundAmountError = useMemo(() => {
    if (!refundDollars.trim()) return "Enter a refund amount in dollars.";
    if (parsedRefundCents === null) {
      return "Enter a valid dollar amount (up to 2 decimal places).";
    }
    if (parsedRefundCents > remainingRefundCents) {
      return `Amount exceeds remaining refundable balance (${formatCurrency(remainingRefundCents / 100)}).`;
    }
    return null;
  }, [refundDollars, parsedRefundCents, remainingRefundCents]);

  const openRefundModal = (order: OrderRow) => {
    const remaining = getRemainingRefundCents(order);
    setSelectedOrder(order);
    setRefundDollars((remaining / 100).toFixed(2));
    setRefundReason("");
    setRefundDialogOpen(true);
  };

  const hasFilters = Boolean(searchInput || statusFilter !== "all");
  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setPage(1);
  };

  const columns: ColumnDef<OrderRow>[] = [
    {
      accessorKey: "orderNumber",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Order #" />
      ),
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setDetailOrderId(row.original.id)}
          className="font-mono text-sm text-primary hover:underline"
        >
          {row.original.orderNumber}
        </button>
      ),
    },
    {
      id: "buyer",
      accessorFn: (row) => row.buyer.businessName || row.buyer.name,
      header: "Buyer",
      cell: ({ row }) =>
        row.original.buyer.businessName || row.original.buyer.name,
    },
    {
      id: "seller",
      accessorFn: (row) => row.seller.businessName || row.seller.name,
      header: "Seller",
      cell: ({ row }) =>
        row.original.seller.businessName || row.original.seller.name,
    },
    {
      accessorKey: "totalPrice",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Amount" />
      ),
      cell: ({ row }) => (
        <div>
          <p className="font-medium">
            {formatCurrency(Number(row.original.totalPrice))}
          </p>
          {Number(row.original.refundedAmount ?? 0) > 0 && (
            <p className="text-xs text-muted-foreground">
              {formatCurrency(Number(row.original.refundedAmount))} refunded
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "paymentStatus",
      header: "Payment",
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <p className="text-sm text-muted-foreground">
            {formatPaymentStatusLabel(row.original.paymentStatus)}
          </p>
          <p className="text-xs capitalize text-muted-foreground">
            Hold: {row.original.escrowStatus}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      cell: ({ row }) => {
        const canCancel = !NON_CANCELLABLE_STATUSES.includes(row.original.status);
        const remaining = getRemainingRefundCents(row.original);
        const canRefund =
          (row.original.paymentStatus === "succeeded" ||
            row.original.paymentStatus === "partially_refunded") &&
          remaining > 0;

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for order ${row.original.orderNumber}`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setDetailOrderId(row.original.id)}>
                <Eye className="mr-2 h-4 w-4" />
                View Details
              </DropdownMenuItem>
              {canRefund && (
                <DropdownMenuItem onClick={() => openRefundModal(row.original)}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Refund
                </DropdownMenuItem>
              )}
              {canCancel && (
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => {
                    setSelectedOrder(row.original);
                    setCancelDialogOpen(true);
                  }}
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Force Cancel
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">Order Management</h1>
          <p className="text-muted-foreground mt-1">
            View, inspect, refund, and monitor all platform orders
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="orderSearch" className="text-xs">
                Order number
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="orderSearch"
                  placeholder="Search by order number..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="w-[180px] space-y-1.5">
              <Label htmlFor="orderStatusFilter" className="text-xs">
                Order status
              </Label>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="orderStatusFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="shipped">Shipped</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="refunded">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {ordersQuery.isLoading ? (
        <StatePanelLoading label="Loading orders" rows={5} />
      ) : ordersQuery.isError ? (
        <QueryErrorState
          title="Orders unavailable"
          description="We could not load platform orders. Try again to reload."
          onRetry={() => void ordersQuery.refetch()}
          isRetrying={ordersQuery.isFetching}
        />
      ) : ordersQuery.data ? (
        <DataTable
          columns={columns}
          data={ordersQuery.data.orders as OrderRow[]}
          serverPagination={{
            page: ordersQuery.data.page,
            totalPages: ordersQuery.data.totalPages,
            total: ordersQuery.data.total,
            limit: ordersQuery.data.limit,
            itemLabel: "orders",
            onPageChange: setPage,
          }}
        />
      ) : null}

      {/* Order Detail Dialog */}
      <Dialog
        open={Boolean(detailOrderId)}
        onOpenChange={(open) => !open && setDetailOrderId(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-mono">
              Order {detail?.orderNumber ?? ""}
            </DialogTitle>
            <DialogDescription>
              Payment identifiers, hold state, refund balance, shipment, disputes,
              and audit notes.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : detailQuery.isError ? (
            <QueryErrorState
              title="Order detail unavailable"
              description="Could not load details for this order."
              onRetry={() => void detailQuery.refetch()}
              isRetrying={detailQuery.isFetching}
            />
          ) : detail ? (
            <div className="space-y-5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={detail.status as OrderStatus} />
                <Badge variant="outline">
                  Payment: {formatPaymentStatusLabel(detail.paymentStatus)}
                </Badge>
                <Badge variant="secondary" className="capitalize">
                  Hold: {detail.escrowStatus}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  Tax: {detail.taxStatus}
                </Badge>
              </div>

              <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Buyer</p>
                  <p className="font-medium">
                    {detail.buyer.businessName || detail.buyer.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{detail.buyer.email}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Seller</p>
                  <p className="font-medium">
                    {detail.seller.businessName || detail.seller.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{detail.seller.email}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs uppercase text-muted-foreground">Listing</p>
                  <p className="font-medium">{detail.listing.title}</p>
                </div>
              </div>

              <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Total Charged</p>
                  <p className="font-semibold">
                    {formatCurrency(Number(detail.totalPrice))}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Refunded</p>
                  <p className="font-semibold">
                    {formatCurrency(Number(detail.refundedAmount ?? 0))}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Remaining Refundable
                  </p>
                  <p className="font-semibold">
                    {formatCurrency(getRemainingRefundCents(detail) / 100)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Subtotal</p>
                  <p>{formatCurrency(Number(detail.subtotal))}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Tax</p>
                  <p>{formatCurrency(Number(detail.taxAmount ?? 0))}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Seller Payout
                  </p>
                  <p>{formatCurrency(Number(detail.sellerPayout))}</p>
                </div>
              </div>

              <div className="space-y-2 rounded-md border p-4">
                <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                  Stripe &amp; Provider References
                </h3>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">PaymentIntent ID</dt>
                    <dd className="font-mono break-all">
                      {detail.stripePaymentIntentId ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Connect Transfer ID</dt>
                    <dd className="font-mono break-all">
                      {detail.stripeTransferId ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Latest Refund ID</dt>
                    <dd className="font-mono break-all">
                      {detail.stripeRefundId ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Transfer Reversal ID</dt>
                    <dd className="font-mono break-all">
                      {detail.stripeTransferReversalId ?? "—"}
                    </dd>
                  </div>
                </dl>
                {detail.transferError && (
                  <p className="rounded bg-destructive/10 p-2 text-xs text-destructive">
                    Transfer error: {detail.transferError}
                  </p>
                )}
              </div>

              {detail.shipment && (
                <div className="space-y-1.5 rounded-md border p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                      Shipment
                    </h3>
                    <Link
                      href="/admin/shipments"
                      className="text-xs text-primary hover:underline"
                    >
                      Open Shipments
                    </Link>
                  </div>
                  <div className="grid gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-muted-foreground">Status: </span>
                      <span className="font-medium capitalize">
                        {detail.shipment.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Carrier: </span>
                      <span>{detail.shipment.carrierName ?? "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">PRO #: </span>
                      <span className="font-mono">
                        {detail.shipment.proNumber ?? "N/A"}
                      </span>
                    </div>
                  </div>
                  {detail.shipment.lastError && (
                    <p className="text-xs text-destructive">
                      Last shipment error: {detail.shipment.lastError}
                    </p>
                  )}
                </div>
              )}

              {(detail.dispute || detail.reconciliationCases.length > 0) && (
                <div className="space-y-2 rounded-md border p-4">
                  <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                    Linked Disputes &amp; Reconciliation Cases
                  </h3>
                  {detail.dispute && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span>
                        Dispute ({detail.dispute.status.replaceAll("_", " ")}):{" "}
                        {detail.dispute.reason}
                      </span>
                      <Link
                        href="/admin/disputes"
                        className="text-primary hover:underline shrink-0"
                      >
                        View in Disputes
                      </Link>
                    </div>
                  )}
                  {detail.reconciliationCases.map((opsCase) => (
                    <div
                      key={opsCase.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span>
                        [{opsCase.severity}] {opsCase.title} ({opsCase.status})
                      </span>
                      <Link
                        href="/admin/reconciliation"
                        className="text-primary hover:underline shrink-0"
                      >
                        View in Reconciliation
                      </Link>
                    </div>
                  ))}
                </div>
              )}

              <Separator />

              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                  Audit &amp; Operational Notes
                </h3>
                {detail.notes ? (
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-xs">
                    {detail.notes}
                  </pre>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No notes recorded on this order.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrderId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Force Cancel Order Dialog */}
      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Force Cancel Order</AlertDialogTitle>
            <AlertDialogDescription>
              This will cancel order {selectedOrder?.orderNumber} and notify both
              the buyer and seller. If payment funds are still held, they will be
              refunded. Shipped or delivered orders cannot be force-cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="cancelReason">Reason</Label>
            <Textarea
              id="cancelReason"
              placeholder="Why is this order being cancelled?"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setCancelReason("")}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!cancelReason.trim() || forceCancelMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (selectedOrder) {
                  forceCancelMutation.mutate({
                    orderId: selectedOrder.id,
                    reason: cancelReason,
                  });
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {forceCancelMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Force Cancel Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Refund Order Dialog */}
      <AlertDialog open={refundDialogOpen} onOpenChange={setRefundDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refund Order</AlertDialogTitle>
            <AlertDialogDescription>
              Issue a full or partial refund for order{" "}
              <strong>{selectedOrder?.orderNumber}</strong>. Buyer and seller
              confirmation emails are only sent after Stripe confirms the refund
              succeeded.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="refundAmountDollars">Refund Amount ($ USD)</Label>
              <Input
                id="refundAmountDollars"
                type="number"
                min="0.01"
                step="0.01"
                max={(remainingRefundCents / 100).toFixed(2)}
                placeholder="0.00"
                value={refundDollars}
                onChange={(e) => setRefundDollars(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Remaining refundable balance:{" "}
                <strong>{formatCurrency(remainingRefundCents / 100)}</strong>
                {selectedOrder &&
                  Number(selectedOrder.refundedAmount ?? 0) > 0 &&
                  ` (Order total: ${formatCurrency(Number(selectedOrder.totalPrice))}, previously refunded: ${formatCurrency(Number(selectedOrder.refundedAmount))})`}
              </p>
              {refundAmountError && (
                <p className="text-xs text-destructive">{refundAmountError}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="refundReason">Reason</Label>
              <Textarea
                id="refundReason"
                placeholder="Reason for the refund"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setRefundReason("");
                setRefundDollars("");
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={
                !refundReason.trim() ||
                Boolean(refundAmountError) ||
                parsedRefundCents === null ||
                refundMutation.isPending
              }
              onClick={(e) => {
                e.preventDefault();
                if (selectedOrder && parsedRefundCents !== null && !refundAmountError) {
                  refundMutation.mutate({
                    orderId: selectedOrder.id,
                    amountCents: parsedRefundCents,
                    reason: refundReason.trim(),
                  });
                }
              }}
            >
              {refundMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Process Refund
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AdminOrdersParamsGate() {
  const searchParams = useSearchParams();
  const orderParam = searchParams.get("order")?.trim() ?? "";
  return (
    <AdminOrdersContent key={orderParam} initialOrderParam={orderParam} />
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<StatePanelLoading label="Loading orders" rows={5} />}>
      <AdminOrdersParamsGate />
    </Suspense>
  );
}
