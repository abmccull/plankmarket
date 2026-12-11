"use client";

import Link from "next/link";
import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { toast } from "sonner";
import {
  Package,
  TrendingUp,
  DollarSign,
  PiggyBank,
  ExternalLink,
  RefreshCw,
  Eye,
} from "lucide-react";
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";

type ShipmentStatus =
  | "pending"
  | "dispatched"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "exception"
  | "cancelled";

interface TrackingEventItem {
  timestamp?: string;
  status?: string;
  location?: string;
  city?: string;
  state?: string;
  description?: string;
  message?: string;
}

interface ShipmentRow {
  recovery: import("@/lib/order-recovery").OrderRecovery;
  id: string;
  orderId: string;
  priority1ShipmentId: string | null;
  carrierName: string | null;
  carrierScac: string | null;
  status: ShipmentStatus;
  isDryRun: boolean;
  proNumber: string | null;
  bolNumber: string | null;
  bolUrl: string | null;
  lastError: string | null;
  trackingEvents: TrackingEventItem[] | null;
  createdAt: Date | string;
  order: {
    id: string;
    orderNumber: string;
    carrierRate: number | null;
    shippingPrice: number | null;
    freightFundingMode:
      | "buyer_pays"
      | "seller_pays"
      | "seller_pays_selected_states";
    buyerFreightCharge: number;
    sellerFreightContribution: number;
    shippingMargin: number | null;
  };
}

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    variant:
      | "default"
      | "secondary"
      | "destructive"
      | "success"
      | "warning"
      | "outline";
  }
> = {
  pending: {
    label: "Pending Pickup",
    variant: "warning",
  },
  dispatched: {
    label: "Dispatched",
    variant: "default",
  },
  in_transit: {
    label: "In Transit",
    variant: "default",
  },
  out_for_delivery: {
    label: "Out for Delivery",
    variant: "default",
  },
  delivered: {
    label: "Delivered",
    variant: "success",
  },
  exception: {
    label: "Exception",
    variant: "destructive",
  },
  cancelled: {
    label: "Cancelled",
    variant: "secondary",
  },
};

export default function AdminShipmentsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [repollingId, setRepollingId] = useState<string | null>(null);
  const [selectedShipment, setSelectedShipment] = useState<ShipmentRow | null>(
    null,
  );
  const limit = 25;

  const shipmentsQuery = trpc.admin.getShipments.useQuery({
    status:
      statusFilter !== "all" ? (statusFilter as ShipmentStatus) : undefined,
    page,
    limit,
  });

  const statsQuery = trpc.admin.getShippingStats.useQuery();

  const utils = trpc.useUtils();

  const repollMutation = trpc.admin.repollShipment.useMutation({
    onSuccess: () => {
      toast.success("Shipment tracking data refreshed");
      void utils.admin.getShipments.invalidate();
      setRepollingId(null);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      setRepollingId(null);
    },
  });

  const columns: ColumnDef<ShipmentRow>[] = [
    {
      id: "orderNumber",
      accessorFn: (row) => row.order.orderNumber,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Order #" />
      ),
      cell: ({ row }) => (
        <Link
          href={`/admin/orders?order=${row.original.order.id}`}
          className="font-mono text-sm font-medium text-primary hover:underline"
        >
          {row.original.order.orderNumber}
        </Link>
      ),
    },
    {
      accessorKey: "carrierName",
      header: "Carrier",
      cell: ({ row }) => <span>{row.original.carrierName ?? "—"}</span>,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const statusConfig =
          STATUS_CONFIG[row.original.status] ?? STATUS_CONFIG.pending;
        return (
          <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
        );
      },
    },
    {
      accessorKey: "isDryRun",
      header: "Provider",
      cell: ({ row }) => (
        <Badge variant={row.original.isDryRun ? "warning" : "success"}>
          {row.original.isDryRun ? "Dry run / unverified" : "Priority1 live"}
        </Badge>
      ),
    },
    {
      accessorKey: "lastError",
      header: "Attention",
      cell: ({ row }) => (
        <div className="max-w-72 space-y-1 text-sm">
          <p className="font-medium">{row.original.recovery.title}</p>
          <p className="text-muted-foreground">
            {row.original.recovery.description}
          </p>
          {row.original.recovery.action && (
            <Link
              className="underline text-primary"
              href={row.original.recovery.action.href}
            >
              {row.original.recovery.action.label}
            </Link>
          )}
        </div>
      ),
    },
    {
      id: "carrierRate",
      accessorFn: (row) => row.order.carrierRate ?? -1,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Carrier Rate" />
      ),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.order.carrierRate != null
            ? formatCurrency(row.original.order.carrierRate)
            : "—"}
        </span>
      ),
    },
    {
      id: "shippingPrice",
      accessorFn: (row) => row.order.shippingPrice ?? -1,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Full Freight" />
      ),
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.order.shippingPrice != null
            ? formatCurrency(row.original.order.shippingPrice)
            : "—"}
        </span>
      ),
    },
    {
      id: "buyerFreightCharge",
      accessorFn: (row) => row.order.buyerFreightCharge,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Buyer Shipping" />
      ),
      cell: ({ row }) => (
        <span>{formatCurrency(row.original.order.buyerFreightCharge)}</span>
      ),
    },
    {
      id: "freightFundingMode",
      header: "Funding",
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-sm">
          {row.original.order.freightFundingMode === "buyer_pays"
            ? "Buyer"
            : row.original.order.freightFundingMode === "seller_pays"
              ? "Seller nationwide"
              : "Seller selected state"}
        </span>
      ),
    },
    {
      id: "sellerFreightContribution",
      accessorFn: (row) => row.order.sellerFreightContribution,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Seller Contribution" />
      ),
      cell: ({ row }) => (
        <span
          className={
            row.original.order.sellerFreightContribution > 0
              ? "font-medium text-amber-700 dark:text-amber-400"
              : "text-muted-foreground"
          }
        >
          {formatCurrency(row.original.order.sellerFreightContribution)}
        </span>
      ),
    },
    {
      id: "margin",
      accessorFn: (row) =>
        row.order.shippingMargin ?? Number.NEGATIVE_INFINITY,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Margin" />
      ),
      cell: ({ row }) => {
        const margin = row.original.order.shippingMargin;
        if (margin === null)
          return <span className="text-muted-foreground">—</span>;
        return (
          <span
            className={
              margin >= 0
                ? "text-green-600 font-medium"
                : "text-red-600 font-medium"
            }
          >
            {formatCurrency(margin)}
          </span>
        );
      },
    },
    {
      accessorKey: "proNumber",
      header: "PRO #",
      cell: ({ row }) =>
        row.original.proNumber ? (
          <span className="font-mono text-sm">{row.original.proNumber}</span>
        ) : (
          <span className="text-muted-foreground">N/A</span>
        ),
    },
    {
      accessorKey: "bolUrl",
      header: "BOL",
      cell: ({ row }) =>
        row.original.bolUrl ? (
          <Button variant="ghost" size="sm" asChild className="h-8 px-2">
            <a
              href={row.original.bolUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View Bill of Lading"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        ) : (
          <span className="text-muted-foreground">N/A</span>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const isRepolling = repollingId === row.original.id;
        return (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedShipment(row.original)}
              aria-label={`Inspect shipment details for order ${row.original.order.orderNumber}`}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRepollingId(row.original.id);
                repollMutation.mutate({ shipmentId: row.original.id });
              }}
              disabled={repollingId !== null}
              aria-label={`Re-poll shipment tracking for order ${row.original.order.orderNumber}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${isRepolling ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </Button>
          </div>
        );
      },
    },
  ];

  const stats = statsQuery.data;
  const data = shipmentsQuery.data;
  const selectedTrackingEvents = Array.isArray(selectedShipment?.trackingEvents)
    ? selectedShipment.trackingEvents
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Shipment Management</h1>
        <p className="text-muted-foreground mt-1">
          Monitor realized shipments, carrier rates, tracking events, and
          shipping margins
        </p>
      </div>

      {/* Stats Cards */}
      {statsQuery.isError ? (
        <QueryErrorState
          title="Shipping KPIs unavailable"
          description="Shipment table remains available. Retry to load freight totals."
          onRetry={() => void statsQuery.refetch()}
          isRetrying={statsQuery.isFetching}
        />
      ) : stats ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <Package className="h-4 w-4" />
                Total Shipments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.totalShipments}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <TrendingUp className="h-4 w-4" />
                Active Shipments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.activeShipments}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <DollarSign className="h-4 w-4" />
                Full Freight Booked
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatCurrency(stats.totalFreightBooked)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <DollarSign className="h-4 w-4" />
                Buyer Shipping
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatCurrency(stats.totalBuyerFreightCharges)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <DollarSign className="h-4 w-4" />
                Seller Contributions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatCurrency(stats.totalSellerFreightContributions)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                <PiggyBank className="h-4 w-4" />
                Total Margin
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {formatCurrency(stats.totalMargin)}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Status:</span>
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending Pickup</SelectItem>
              <SelectItem value="dispatched">Dispatched</SelectItem>
              <SelectItem value="in_transit">In Transit</SelectItem>
              <SelectItem value="out_for_delivery">Out for Delivery</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="exception">Exception</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      {shipmentsQuery.isLoading ? (
        <StatePanelLoading label="Loading shipments" rows={5} />
      ) : shipmentsQuery.isError ? (
        <QueryErrorState
          title="Shipments unavailable"
          description="We could not load shipments. Try again to reload."
          onRetry={() => void shipmentsQuery.refetch()}
          isRetrying={shipmentsQuery.isFetching}
        />
      ) : data && data.items.length > 0 ? (
        <DataTable
          columns={columns}
          data={data.items as ShipmentRow[]}
          serverPagination={{
            page: data.page,
            totalPages: data.totalPages,
            total: data.total,
            limit: data.limit,
            itemLabel: "shipments",
            onPageChange: setPage,
          }}
        />
      ) : (
        <div className="text-center py-12">
          <p className="text-muted-foreground">No shipments found</p>
        </div>
      )}

      {/* Shipment Detail Modal */}
      <Dialog
        open={Boolean(selectedShipment)}
        onOpenChange={(open) => !open && setSelectedShipment(null)}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono">
              Shipment for {selectedShipment?.order.orderNumber}
            </DialogTitle>
            <DialogDescription>
              Priority1 diagnostics, errors, and full carrier tracking timeline.
            </DialogDescription>
          </DialogHeader>

          {selectedShipment && (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Priority1 Shipment ID
                  </p>
                  <p className="font-mono text-xs">
                    {selectedShipment.priority1ShipmentId ?? "Not assigned"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Carrier / SCAC
                  </p>
                  <p>
                    {selectedShipment.carrierName ?? "—"}
                    {selectedShipment.carrierScac
                      ? ` (${selectedShipment.carrierScac})`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">PRO #</p>
                  <p className="font-mono">
                    {selectedShipment.proNumber ?? "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">BOL #</p>
                  <p className="font-mono">
                    {selectedShipment.bolNumber ?? "N/A"}
                  </p>
                </div>
              </div>

              {selectedShipment.lastError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">
                  <p className="text-xs font-semibold uppercase">Last Error</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                    {selectedShipment.lastError}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="font-semibold">
                  Tracking Events ({selectedTrackingEvents.length})
                </h3>
                {selectedTrackingEvents.length > 0 ? (
                  <div className="space-y-2 rounded-md border p-3">
                    {selectedTrackingEvents.map((ev, index) => (
                      <div
                        key={`${ev.timestamp ?? "ev"}-${index}`}
                        className="border-l-2 pl-3 text-sm"
                      >
                        <p className="font-medium">
                          {ev.status || ev.description || ev.message || "Update"}
                        </p>
                        {(ev.description || ev.message) && ev.status && (
                          <p className="text-xs text-muted-foreground">
                            {ev.description || ev.message}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {ev.timestamp ? formatDate(ev.timestamp) : "No timestamp"}
                          {ev.location
                            ? ` · ${ev.location}`
                            : ev.city || ev.state
                              ? ` · ${[ev.city, ev.state].filter(Boolean).join(", ")}`
                              : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No tracking events recorded yet.
                  </p>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            {selectedShipment && (
              <Button variant="outline" asChild>
                <Link href={`/admin/orders?order=${selectedShipment.order.id}`}>
                  Open Order
                </Link>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setSelectedShipment(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
