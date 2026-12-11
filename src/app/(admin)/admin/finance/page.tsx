"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { OrderStatusBadge } from "@/components/dashboard/status-badge";
import {
  Loader2,
  DollarSign,
  TrendingUp,
  Receipt,
  Wallet,
  CreditCard,
  ShoppingCart,
  Search,
  X,
  AlertTriangle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { OrderStatus } from "@/types";

const statusVariant: Record<
  string,
  "default" | "success" | "warning" | "destructive" | "secondary" | "info" | "outline"
> = {
  pending: "warning",
  confirmed: "info",
  processing: "info",
  shipped: "secondary",
  delivered: "success",
  cancelled: "destructive",
  refunded: "destructive",
};

function formatYearMonthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  if (!year || !month) return yearMonth;
  // Construct in local calendar time so US timezones never shift YYYY-MM-01 back one month.
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
  });
}

export default function AdminFinancePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Finance</h1>
        <p className="text-muted-foreground mt-1">
          Platform financial performance and analytics (realized paid orders)
        </p>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="failed-transfers">Failed Transfers</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab />
        </TabsContent>

        <TabsContent value="transactions">
          <TransactionsTab />
        </TabsContent>

        <TabsContent value="failed-transfers">
          <FailedTransfersTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ─── Overview Tab ─── */

function OverviewTab() {
  const financeQuery = trpc.admin.getFinanceStats.useQuery();

  if (financeQuery.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (financeQuery.isError || !financeQuery.data) {
    return (
      <div className="mt-4">
        <QueryErrorState
          title="Finance overview unavailable"
          description="We could not load platform financial metrics. Try again to reload realized totals."
          onRetry={() => void financeQuery.refetch()}
          isRetrying={financeQuery.isFetching}
        />
      </div>
    );
  }

  const { summary, byStatus, monthlyTrend, escrowBreakdown, topSellers, recentOrders } =
    financeQuery.data;

  const chartData = monthlyTrend.map((m) => ({
    month: m.month,
    label: formatYearMonthLabel(m.month),
    gmv: Number(m.gmv),
    fees: Number(m.buyerFees) + Number(m.sellerFees),
    orders: m.orderCount,
  }));

  return (
    <div className="space-y-6 mt-4">
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Realized GMV" value={formatCurrency(Number(summary.totalGmv))} icon={DollarSign} />
        <KpiCard title="Platform Gross Revenue" value={formatCurrency(Number(summary.platformRevenue))} icon={TrendingUp} />
        <KpiCard title="Avg Order Value" value={formatCurrency(Number(summary.avgOrderValue))} icon={ShoppingCart} />
        <KpiCard title="Buyer Fees" value={formatCurrency(Number(summary.totalBuyerFees))} icon={Receipt} />
        <KpiCard title="Seller Fees" value={formatCurrency(Number(summary.totalSellerFees))} icon={CreditCard} />
        <KpiCard title="Seller Stripe Fees" value={formatCurrency(Number(summary.totalSellerStripeFees))} icon={CreditCard} />
        <KpiCard title="Platform Stripe Fees" value={formatCurrency(Number(summary.totalPlatformStripeFees))} icon={Wallet} />
        <KpiCard title="Full Freight Booked" value={formatCurrency(Number(summary.totalFreightBooked))} icon={ShoppingCart} />
        <KpiCard title="Buyer Shipping" value={formatCurrency(Number(summary.totalBuyerFreightCharges))} icon={Receipt} />
        <KpiCard title="Seller Shipping Contributions" value={formatCurrency(Number(summary.totalSellerFreightContributions))} icon={CreditCard} />
        <KpiCard title="Shipping Margin" value={formatCurrency(Number(summary.totalShippingMargin))} icon={TrendingUp} />
        <KpiCard title="Net Seller Payouts" value={formatCurrency(Number(summary.totalPayouts))} icon={Wallet} />
      </div>

      {/* GMV and platform fees over time */}
      <Card>
        <CardHeader>
          <CardTitle>GMV and Platform Fees Over Time</CardTitle>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="label" className="text-xs" />
                <YAxis className="text-xs" tickFormatter={(v: number) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  formatter={(value, name) => [formatCurrency(Number(value)), name === "gmv" ? "GMV" : "Platform Fees"]}
                  labelFormatter={(label) => String(label)}
                />
                <Area type="monotone" dataKey="gmv" name="gmv" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.15} />
                <Area type="monotone" dataKey="fees" name="fees" stroke="hsl(var(--secondary))" fill="hsl(var(--secondary))" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-muted-foreground text-center py-8">No data yet</p>
          )}
        </CardContent>
      </Card>

      {/* Order Volume */}
      <Card>
        <CardHeader>
          <CardTitle>Realized Order Volume</CardTitle>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="label" className="text-xs" />
                <YAxis className="text-xs" allowDecimals={false} />
                <Tooltip formatter={(value) => [Number(value), "Orders"]} labelFormatter={(label) => String(label)} />
                <Bar dataKey="orders" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-muted-foreground text-center py-8">No data yet</p>
          )}
        </CardContent>
      </Card>

      {/* Order and payment-release status */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>GMV by Order Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {byStatus.map((s) => (
                <div key={s.status} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant={statusVariant[s.status] ?? "outline"}>{s.status}</Badge>
                    <span className="text-sm text-muted-foreground">{s.count} orders</span>
                  </div>
                  <span className="font-medium">{formatCurrency(Number(s.gmv))}</span>
                </div>
              ))}
              {byStatus.length === 0 && <p className="text-muted-foreground text-sm">No orders yet</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Release Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {escrowBreakdown.map((e) => (
                <div key={e.escrowStatus} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">{e.escrowStatus}</Badge>
                    <span className="text-sm text-muted-foreground">{e.count} orders</span>
                  </div>
                  <span className="font-medium">{formatCurrency(Number(e.total))}</span>
                </div>
              ))}
              {escrowBreakdown.length === 0 && <p className="text-muted-foreground text-sm">No orders yet</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Sellers & Recent Transactions */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top Sellers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {topSellers.map((seller, i) => (
                <div key={seller.sellerId} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-bold">{i + 1}</span>
                    <div>
                      <p className="text-sm font-medium leading-none">{seller.businessName || seller.sellerName}</p>
                      <p className="text-xs text-muted-foreground">{seller.orderCount} orders</p>
                    </div>
                  </div>
                  <span className="font-medium">{formatCurrency(Number(seller.gmv))}</span>
                </div>
              ))}
              {topSellers.length === 0 && <p className="text-muted-foreground text-sm">No sellers yet</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between">
                  <div>
                    <Link
                      href={`/admin/orders?order=${order.id}`}
                      className="text-sm font-mono text-primary hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusVariant[order.status] ?? "outline"}>{order.status}</Badge>
                    <span className="font-medium">{formatCurrency(Number(order.totalPrice))}</span>
                  </div>
                </div>
              ))}
              {recentOrders.length === 0 && <p className="text-muted-foreground text-sm">No orders yet</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ─── Transactions Tab ─── */

function TransactionsTab() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [escrowFilter, setEscrowFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryInput = {
    search: debouncedSearch || undefined,
    status:
      statusFilter !== "all"
        ? (statusFilter as "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded")
        : undefined,
    escrowStatus: escrowFilter !== "all" ? escrowFilter : undefined,
    page,
    limit: 50,
  };

  const transactionsQuery = trpc.admin.getFinanceTransactions.useQuery(queryInput);

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setEscrowFilter("all");
    setPage(1);
  };

  const hasFilters = Boolean(
    searchInput || statusFilter !== "all" || escrowFilter !== "all",
  );
  const data = transactionsQuery.data;

  return (
    <div className="space-y-4 mt-4">
      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="financeTransactionSearch"
                className="text-xs font-medium text-muted-foreground mb-1.5 block"
              >
                Search
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="financeTransactionSearch"
                  placeholder="Order number..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="w-[160px]">
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Order Status
              </label>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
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

            <div className="w-[160px]">
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Payment Release Status
              </label>
              <Select
                value={escrowFilter}
                onValueChange={(v) => {
                  setEscrowFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Payment States</SelectItem>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="held">Held</SelectItem>
                  <SelectItem value="released">Released</SelectItem>
                  <SelectItem value="refunded">Refunded</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9">
                <X className="h-4 w-4 mr-1" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      {transactionsQuery.isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : transactionsQuery.isError ? (
        <QueryErrorState
          title="Transactions unavailable"
          description="We could not load financial transactions. Retry to try again."
          onRetry={() => void transactionsQuery.refetch()}
          isRetrying={transactionsQuery.isFetching}
        />
      ) : data && data.transactions.length > 0 ? (
        <>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order #</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Buyer</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Listing</TableHead>
                  <TableHead className="text-right">Qty (sqft)</TableHead>
                  <TableHead className="text-right">$/sqft</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead className="text-right">Buyer Fee</TableHead>
                  <TableHead className="text-right">Seller Fee</TableHead>
                  <TableHead className="text-right">Seller Stripe Fee</TableHead>
                  <TableHead className="text-right">Platform Stripe Fee</TableHead>
                  <TableHead className="text-right">Full Freight</TableHead>
                  <TableHead>Freight Funding</TableHead>
                  <TableHead className="text-right">Buyer Shipping</TableHead>
                  <TableHead className="text-right">Seller Shipping</TableHead>
                  <TableHead className="text-right">Buyer Total</TableHead>
                  <TableHead className="text-right">Net Payout</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Payment Release</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="font-mono text-sm">
                      <Link
                        href={`/admin/orders?order=${tx.id}`}
                        className="text-primary hover:underline"
                      >
                        {tx.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDate(tx.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {tx.buyer.businessName || tx.buyer.name}
                    </TableCell>
                    <TableCell className="text-sm">
                      {tx.seller.businessName || tx.seller.name}
                    </TableCell>
                    <TableCell className="text-sm max-w-[160px] truncate">
                      {tx.listing.title}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {Number(tx.quantitySqFt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.pricePerSqFt))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.subtotal))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.buyerFee))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.sellerFee))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.sellerStripeFee))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.platformStripeFee))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.shippingPrice ?? 0))}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {tx.freightFundingMode === "buyer_pays"
                        ? "Buyer"
                        : tx.freightFundingMode === "seller_pays"
                          ? "Seller nationwide"
                          : "Seller selected state"}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.buyerFreightCharge))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.sellerFreightContribution))}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums">
                      {formatCurrency(Number(tx.totalPrice))}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatCurrency(Number(tx.sellerPayout))}
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={tx.status as OrderStatus} />
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {tx.escrowStatus}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(data.page - 1) * data.limit + 1}–
              {Math.min(data.page * data.limit, data.total)} of {data.total} transactions
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= data.totalPages}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-12">
          <p className="text-muted-foreground">
            {hasFilters ? "No transactions match your filters" : "No transactions yet"}
          </p>
        </div>
      )}
    </div>
  );
}

/* ─── Failed Transfers Tab ─── */

interface FailedTransferRow {
  id: string;
  orderNumber: string;
  sellerPayout: number;
  escrowStatus: string;
  transferFailedAt: Date | string | null;
  transferError: string | null;
  seller: { id: string; name: string; businessName: string | null } | null;
}

function FailedTransfersTab() {
  const failedTransfersQuery = trpc.admin.getFailedTransfers.useQuery();
  const utils = trpc.useUtils();
  const [expandedErrors, setExpandedErrors] = useState<Record<string, boolean>>({});
  const [confirmOrder, setConfirmOrder] = useState<FailedTransferRow | null>(null);
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null);

  const retryMutation = trpc.admin.retryTransfer.useMutation({
    onSuccess: () => {
      toast.success("Transfer retry queued");
      void utils.admin.getFailedTransfers.invalidate();
      setConfirmOrder(null);
      setRetryingOrderId(null);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      setRetryingOrderId(null);
    },
  });

  if (failedTransfersQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (failedTransfersQuery.isError) {
    return (
      <div className="mt-4">
        <QueryErrorState
          title="Failed transfers unavailable"
          description="We could not load failed seller payouts. Retry to inspect any blocked transfers."
          onRetry={() => void failedTransfersQuery.refetch()}
          isRetrying={failedTransfersQuery.isFetching}
        />
      </div>
    );
  }

  const failedTransfers = (failedTransfersQuery.data ?? []) as FailedTransferRow[];

  if (!failedTransfers.length) {
    return (
      <div className="text-center py-12 mt-4">
        <p className="text-muted-foreground">No failed transfers</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 mt-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Failed Transfers ({failedTransfers.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order #</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead className="text-right">Net Payout</TableHead>
                  <TableHead>Failed At</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {failedTransfers.map((order) => {
                  const isExpanded = Boolean(expandedErrors[order.id]);
                  const isRetrying = retryingOrderId === order.id;
                  const errorText = order.transferError || "Unknown error";

                  return (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-sm">
                        <Link
                          href={`/admin/orders?order=${order.id}`}
                          className="text-primary hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {order.seller?.businessName || order.seller?.name || "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(Number(order.sellerPayout))}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {order.transferFailedAt
                          ? formatDate(order.transferFailedAt)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-destructive max-w-[360px]">
                        <div className="space-y-1">
                          <p
                            className={
                              isExpanded
                                ? "whitespace-pre-wrap break-words"
                                : "truncate"
                            }
                          >
                            {errorText}
                          </p>
                          {errorText.length > 60 && (
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="h-auto p-0 text-xs"
                              onClick={() =>
                                setExpandedErrors((prev) => ({
                                  ...prev,
                                  [order.id]: !prev[order.id],
                                }))
                              }
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="mr-1 h-3 w-3" />
                                  Show less
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="mr-1 h-3 w-3" />
                                  Show full error
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={retryingOrderId !== null}
                          onClick={() => setConfirmOrder(order)}
                        >
                          {isRetrying ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <RotateCcw className="mr-1 h-3 w-3" />
                          )}
                          Retry
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(confirmOrder)}
        onOpenChange={(open) => !open && setConfirmOrder(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retry seller payout transfer?</AlertDialogTitle>
            <AlertDialogDescription>
              Re-queue the Stripe Connect transfer of{" "}
              <strong>
                {confirmOrder
                  ? formatCurrency(Number(confirmOrder.sellerPayout))
                  : ""}
              </strong>{" "}
              for order <strong>{confirmOrder?.orderNumber}</strong> to{" "}
              <strong>
                {confirmOrder?.seller?.businessName ||
                  confirmOrder?.seller?.name ||
                  "the seller"}
              </strong>
              ? Confirm the underlying Connect account issue is resolved first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={retryMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!confirmOrder) return;
                setRetryingOrderId(confirmOrder.id);
                retryMutation.mutate({ orderId: confirmOrder.id });
              }}
            >
              {retryMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Queue Transfer Retry
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─── KPI Card ─── */

function KpiCard({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}
