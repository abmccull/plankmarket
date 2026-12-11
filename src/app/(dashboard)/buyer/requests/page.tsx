"use client";

import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { QueryErrorState } from "@/components/ui/state-panel";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileText,
  Plus,
  MessageSquare,
  MapPin,
  Clock,
  MoreVertical,
  XOctagon,
  Trash2,
} from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

const STATUS_VARIANT: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  open: "default",
  closed: "secondary",
  matched: "secondary",
  expired: "destructive",
};

const URGENCY_LABEL: Record<string, string> = {
  asap: "ASAP",
  "2_weeks": "2 Weeks",
  "4_weeks": "4 Weeks",
  flexible: "Flexible",
};

function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BuyerRequestsPage() {
  const utils = trpc.useUtils();
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, isFetching, refetch } =
    trpc.buyerRequest.getMyRequests.useQuery({
      page,
      limit: PAGE_SIZE,
    });

  const [confirmAction, setConfirmAction] = useState<{
    type: "close" | "delete";
    requestId: string;
  } | null>(null);

  const closeMutation = trpc.buyerRequest.close.useMutation({
    onSuccess: () => {
      toast.success("Request closed");
      setConfirmAction(null);
      utils.buyerRequest.getMyRequests.invalidate();
    },
    onError: () => toast.error("Failed to close request"),
  });

  const deleteMutation = trpc.buyerRequest.delete.useMutation({
    onSuccess: () => {
      toast.success("Request deleted");
      setConfirmAction(null);
      utils.buyerRequest.getMyRequests.invalidate();
    },
    onError: () => toast.error("Failed to delete request"),
  });

  const requests = data?.items ?? [];
  const isPending = closeMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">My Requests</h1>
          <p className="text-muted-foreground mt-1">
            Post what you need and let sellers come to you
          </p>
        </div>
        <Button asChild>
          <Link href="/buyer/requests/new">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            New Request
          </Link>
        </Button>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <QueryErrorState
          title="We couldn't load your requests"
          description="Check your connection and try loading your requests again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : requests.length === 0 ? (
        <div className="text-center py-16 border rounded-lg bg-muted/20">
          <FileText
            className="mx-auto h-12 w-12 text-muted-foreground mb-4"
            aria-hidden="true"
          />
          <h3 className="text-lg font-semibold">No requests yet</h3>
          <p className="text-muted-foreground mt-1 mb-4">
            Post what you&apos;re looking for and sellers will respond!
          </p>
          <Button asChild>
            <Link href="/buyer/requests/new">
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Post a Request
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {requests.map((req) => {
              const isEditable =
                req.status === "open" || req.status === "matched";

              return (
                <div key={req.id} className="relative">
                  <Link href={`/buyer/requests/${req.id}`}>
                    <Card className="hover:border-primary/50 transition-colors cursor-pointer">
                      <CardContent className="p-4 pr-12">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex-1 min-w-0 space-y-2">
                            {/* Title + status */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="font-semibold truncate">
                                {req.title}
                              </h2>
                              <Badge
                                variant={
                                  STATUS_VARIANT[req.status] ?? "outline"
                                }
                                className="capitalize"
                              >
                                {req.status}
                              </Badge>
                            </div>

                            {/* Material badges */}
                            {req.materialTypes &&
                              req.materialTypes.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {req.materialTypes.map((m) => (
                                    <Badge
                                      key={m}
                                      variant="outline"
                                      className="text-xs capitalize"
                                    >
                                      {m.replace(/_/g, " ")}
                                    </Badge>
                                  ))}
                                </div>
                              )}

                            {/* Key details */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                              {req.minTotalSqFt || req.maxTotalSqFt ? (
                                <span>
                                  {req.minTotalSqFt?.toLocaleString() ?? "0"}
                                  {req.maxTotalSqFt
                                    ? `–${req.maxTotalSqFt.toLocaleString()}`
                                    : "+"}
                                  {" sq ft"}
                                </span>
                              ) : null}
                              {req.priceMaxPerSqFt && (
                                <span>
                                  Up to {formatCurrency(req.priceMaxPerSqFt)}/sq
                                  ft
                                </span>
                              )}
                              {req.destinationZip && (
                                <span className="flex items-center gap-1">
                                  <MapPin
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  {req.destinationZip}
                                </span>
                              )}
                              {req.urgency && (
                                <span className="flex items-center gap-1">
                                  <Clock
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  {URGENCY_LABEL[req.urgency] ?? req.urgency}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right side metadata */}
                          <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <MessageSquare
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {req.responseCount ?? 0}{" "}
                                {req.responseCount === 1
                                  ? "response"
                                  : "responses"}
                              </span>
                            </div>
                            <span>{formatDate(req.createdAt)}</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>

                  {/* Action menu */}
                  <div className="absolute top-3 right-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          aria-label="Request actions"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {isEditable && (
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setConfirmAction({
                                type: "close",
                                requestId: req.id,
                              });
                            }}
                          >
                            <XOctagon className="mr-2 h-4 w-4" />
                            Close Request
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setConfirmAction({
                              type: "delete",
                              requestId: req.id,
                            });
                          }}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t pt-4">
              <p className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages} ({data.total} requests)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || isFetching}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!data.hasMore || isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Confirmation dialog */}
      <AlertDialog
        open={!!confirmAction}
        onOpenChange={(open) => {
          if (!open && !isPending) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "close"
                ? "Close this request?"
                : "Delete this request?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "close"
                ? "Sellers will no longer be able to respond. You can still view responses you've already received."
                : "This will permanently delete the request and all seller responses. This action cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isPending}
              className={
                confirmAction?.type === "delete"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={(e) => {
                e.preventDefault();
                if (!confirmAction) return;
                if (confirmAction.type === "close") {
                  closeMutation.mutate({ requestId: confirmAction.requestId });
                } else {
                  deleteMutation.mutate({ requestId: confirmAction.requestId });
                }
              }}
            >
              {isPending && (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              )}
              {confirmAction?.type === "close" ? "Close Request" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

