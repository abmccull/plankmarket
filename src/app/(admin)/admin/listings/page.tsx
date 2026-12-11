"use client";

import { useEffect, useState } from "react";
import { SpecificationReview } from "@/components/admin/specification-review";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc/client";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ListingStatusBadge } from "@/components/dashboard/status-badge";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { toast } from "sonner";
import {
  Loader2,
  MoreHorizontal,
  Flag,
  FlagOff,
  ExternalLink,
  ReceiptText,
  Search,
  X,
} from "lucide-react";
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import type { ListingStatus } from "@/types";

interface ListingRow {
  id: string;
  title: string;
  seller: {
    name: string;
    businessName: string | null;
  };
  askPricePerSqFt: number;
  status: ListingStatus;
  stripeTaxCode: string | null;
  taxCodeStatus: "unassigned" | "pending_review" | "verified";
  createdAt: Date | string;
}

export default function AdminListingsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [taxStatusFilter, setTaxStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 25;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const listingsQuery = trpc.admin.getListings.useQuery({
    query: debouncedQuery || undefined,
    status:
      statusFilter === "all" ? undefined : (statusFilter as ListingStatus),
    taxCodeStatus:
      taxStatusFilter === "all"
        ? undefined
        : (taxStatusFilter as "unassigned" | "pending_review" | "verified"),
    page,
    limit,
  });
  const utils = trpc.useUtils();

  const [specReviewId, setSpecReviewId] = useState<string | null>(null);
  const [flagDialogOpen, setFlagDialogOpen] = useState(false);
  const [unflagDialogOpen, setUnflagDialogOpen] = useState(false);
  const [selectedListing, setSelectedListing] = useState<ListingRow | null>(
    null,
  );
  const [flagReason, setFlagReason] = useState("");
  const [taxDialogOpen, setTaxDialogOpen] = useState(false);
  const [taxReviewAction, setTaxReviewAction] = useState<"verify" | "clear">(
    "verify",
  );
  const [taxCode, setTaxCode] = useState("");
  const [taxClearReason, setTaxClearReason] = useState("");

  const flagMutation = trpc.admin.flagListing.useMutation({
    onSuccess: () => {
      toast.success("Listing flagged and removed from marketplace");
      void utils.admin.getListings.invalidate();
      setFlagDialogOpen(false);
      setFlagReason("");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const unflagMutation = trpc.admin.unflagListing.useMutation({
    onSuccess: () => {
      toast.success("Listing restored to marketplace");
      void utils.admin.getListings.invalidate();
      setUnflagDialogOpen(false);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const taxCodeMutation = trpc.admin.setListingTaxCode.useMutation({
    onSuccess: () => {
      toast.success(
        taxReviewAction === "verify"
          ? "Tax code verified"
          : "Tax code cleared",
      );
      void utils.admin.getListings.invalidate();
      void utils.admin.getTaxReadiness.invalidate();
      setTaxDialogOpen(false);
      setTaxCode("");
      setTaxClearReason("");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const hasFilters = Boolean(
    searchInput || statusFilter !== "all" || taxStatusFilter !== "all",
  );

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setStatusFilter("all");
    setTaxStatusFilter("all");
    setPage(1);
  };

  const columns: ColumnDef<ListingRow>[] = [
    {
      accessorKey: "title",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Title" />
      ),
      cell: ({ row }) => (
        <div className="max-w-[300px] truncate">{row.original.title}</div>
      ),
    },
    {
      id: "seller",
      accessorFn: (row) => row.seller.businessName || row.seller.name,
      header: "Seller",
      cell: ({ row }) =>
        row.original.seller.businessName || row.original.seller.name,
    },
    {
      accessorKey: "askPricePerSqFt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Price" />
      ),
      cell: ({ row }) => formatCurrency(row.original.askPricePerSqFt),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <ListingStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: "taxCodeStatus",
      header: "Tax code",
      cell: ({ row }) => (
        <div className="space-y-1">
          <Badge
            variant={
              row.original.taxCodeStatus === "verified"
                ? "success"
                : "outline"
            }
          >
            {row.original.taxCodeStatus === "verified"
              ? "Verified"
              : "Not ready"}
          </Badge>
          {row.original.stripeTaxCode && (
            <p className="font-mono text-xs text-muted-foreground">
              {row.original.stripeTaxCode}
            </p>
          )}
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
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={`Actions for ${row.original.title}`}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setSpecReviewId(row.original.id)}>
              Review product specifications
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a
                href={`/listings/${row.original.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                View Listing
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setSelectedListing(row.original);
                setTaxReviewAction("verify");
                setTaxCode(row.original.stripeTaxCode ?? "");
                setTaxDialogOpen(true);
              }}
            >
              <ReceiptText className="mr-2 h-4 w-4" />
              Review tax code
            </DropdownMenuItem>
            {row.original.taxCodeStatus === "verified" && (
              <DropdownMenuItem
                onClick={() => {
                  setSelectedListing(row.original);
                  setTaxReviewAction("clear");
                  setTaxClearReason("");
                  setTaxDialogOpen(true);
                }}
              >
                <ReceiptText className="mr-2 h-4 w-4" />
                Clear tax code
              </DropdownMenuItem>
            )}
            {row.original.status === "active" && (
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => {
                  setSelectedListing(row.original);
                  setFlagDialogOpen(true);
                }}
              >
                <Flag className="mr-2 h-4 w-4" />
                Flag Listing
              </DropdownMenuItem>
            )}
            {row.original.status === "archived" && (
              <DropdownMenuItem
                onClick={() => {
                  setSelectedListing(row.original);
                  setUnflagDialogOpen(true);
                }}
              >
                <FlagOff className="mr-2 h-4 w-4" />
                Unflag / Restore
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">Listing Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage listings, specification reviews, and tax code readiness
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="listingSearch" className="text-xs">
                Search listing title
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="listingSearch"
                  placeholder="Search listings..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="w-[160px] space-y-1.5">
              <Label htmlFor="listingStatusFilter" className="text-xs">
                Status
              </Label>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="listingStatusFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="sold">Sold</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[180px] space-y-1.5">
              <Label htmlFor="listingTaxFilter" className="text-xs">
                Tax code status
              </Label>
              <Select
                value={taxStatusFilter}
                onValueChange={(value) => {
                  setTaxStatusFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="listingTaxFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All tax states</SelectItem>
                  <SelectItem value="verified">Verified</SelectItem>
                  <SelectItem value="pending_review">Pending review</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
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

      {listingsQuery.isLoading ? (
        <StatePanelLoading label="Loading listings" rows={5} />
      ) : listingsQuery.isError ? (
        <QueryErrorState
          title="Listings unavailable"
          description="We could not load marketplace listings. Try again to reload."
          onRetry={() => void listingsQuery.refetch()}
          isRetrying={listingsQuery.isFetching}
        />
      ) : listingsQuery.data ? (
        <DataTable
          columns={columns}
          data={listingsQuery.data.listings as ListingRow[]}
          serverPagination={{
            page: listingsQuery.data.page,
            totalPages: listingsQuery.data.totalPages,
            total: listingsQuery.data.total,
            limit: listingsQuery.data.limit,
            itemLabel: "listings",
            onPageChange: setPage,
          }}
        />
      ) : null}

      <Dialog
        open={specReviewId !== null}
        onOpenChange={(open) => {
          if (!open) setSpecReviewId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review product specifications</DialogTitle>
          </DialogHeader>
          {specReviewId && (
            <SpecificationReview
              key={specReviewId}
              listingId={specReviewId}
              onComplete={() => {
                setSpecReviewId(null);
                void utils.admin.getListings.invalidate();
                toast.success("Specification evidence review saved");
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Tax Code Dialog */}
      <AlertDialog open={taxDialogOpen} onOpenChange={setTaxDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {taxReviewAction === "verify"
                ? "Verify listing tax code"
                : "Clear listing tax code"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {taxReviewAction === "verify"
                ? "Enter only the Stripe Tax code approved for this flooring inventory. This administrative decision is audited; PlankMarket will not infer or auto-assign a category."
                : "Clearing the code immediately makes this listing ineligible for tax-enabled checkout. Record why the prior verification is no longer valid."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            {taxReviewAction === "verify" ? (
              <>
                <Label htmlFor="listingTaxCode">Stripe Tax code</Label>
                <Input
                  id="listingTaxCode"
                  value={taxCode}
                  onChange={(event) => setTaxCode(event.target.value)}
                  placeholder="txcd_..."
                  autoComplete="off"
                />
              </>
            ) : (
              <>
                <Label htmlFor="taxClearReason">Reason</Label>
                <Textarea
                  id="taxClearReason"
                  value={taxClearReason}
                  onChange={(event) => setTaxClearReason(event.target.value)}
                  rows={3}
                  placeholder="Why is this tax code no longer approved?"
                />
              </>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={
                taxCodeMutation.isPending ||
                (taxReviewAction === "verify"
                  ? !/^txcd_\d+$/.test(taxCode.trim())
                  : taxClearReason.trim().length < 10)
              }
              onClick={(event) => {
                event.preventDefault();
                if (!selectedListing) return;
                if (taxReviewAction === "verify") {
                  taxCodeMutation.mutate({
                    action: "verify",
                    listingId: selectedListing.id,
                    taxCode: taxCode.trim(),
                  });
                } else {
                  taxCodeMutation.mutate({
                    action: "clear",
                    listingId: selectedListing.id,
                    reason: taxClearReason.trim(),
                  });
                }
              }}
            >
              {taxCodeMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {taxReviewAction === "verify" ? "Verify code" : "Clear code"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Flag Listing Dialog */}
      <AlertDialog open={flagDialogOpen} onOpenChange={setFlagDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Flag Listing</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove &quot;{selectedListing?.title}&quot; from the
              marketplace and notify the seller. Please provide a reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="flagReason">Reason</Label>
            <Textarea
              id="flagReason"
              placeholder="Why is this listing being flagged?"
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setFlagReason("")}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!flagReason.trim() || flagMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (selectedListing) {
                  flagMutation.mutate({
                    listingId: selectedListing.id,
                    reason: flagReason,
                  });
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {flagMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Flag Listing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unflag Listing Dialog */}
      <AlertDialog open={unflagDialogOpen} onOpenChange={setUnflagDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore Listing</AlertDialogTitle>
            <AlertDialogDescription>
              This will restore &quot;{selectedListing?.title}&quot; to the
              marketplace and notify the seller (requires the seller account to
              be active and verified).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={unflagMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (selectedListing) {
                  unflagMutation.mutate({
                    listingId: selectedListing.id,
                  });
                }
              }}
            >
              {unflagMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Restore Listing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
