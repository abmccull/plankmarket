"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Loader2, PackageOpen } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

function sampleStatusBadgeVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" | "success" | "warning" {
  switch (status) {
    case "approved":
    case "delivered":
      return "success";
    case "shipped":
      return "default";
    case "requested":
    case "pending":
      return "warning";
    case "declined":
    case "cancelled":
      return "destructive";
    default:
      return "secondary";
  }
}

export default function BuyerSamplesPage() {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{
    requestId: string;
    listingTitle: string;
  } | null>(null);

  const utils = trpc.useUtils();
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.sampleRequest.getMyRequests.useQuery();
  const actOnRequest = trpc.sampleRequest.act.useMutation({
    onSuccess: async () => {
      await utils.sampleRequest.getMyRequests.invalidate();
    },
  });

  const updateReason = (requestId: string, reason: string) => {
    setReasons((current) => ({ ...current, [requestId]: reason }));
  };

  const runAction = async (
    requestId: string,
    action: "cancel" | "deliver",
  ) => {
    setPendingRequestId(requestId);
    try {
      await actOnRequest.mutateAsync({
        requestId,
        action,
        reason:
          (action === "cancel" ? reasons[requestId]?.trim() : undefined) ||
          (action === "cancel"
            ? "Buyer cancelled the sample request"
            : "Buyer confirmed the sample arrived"),
      });
      setCancelTarget(null);
      toast.success(
        action === "cancel"
          ? "Sample request cancelled"
          : "Sample marked as delivered",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
    } finally {
      setPendingRequestId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Samples</h1>
        <p className="mt-1 text-muted-foreground">
          Track sample requests separately from your orders.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <QueryErrorState
          title="We couldn't load your sample requests"
          description="Check your connection and try reloading your sample requests."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : !data || data.length === 0 ? (
        <div className="rounded-lg border bg-muted/20 py-12 text-center">
          <PackageOpen className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="text-lg font-semibold">No sample requests yet</h3>
          <p className="mt-1 text-muted-foreground">
            Request samples from listings that support direct seller fulfillment.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((request) => {
            const isCardPending = pendingRequestId === request.id;
            const canCancel = request.allowedActions.includes("cancel");
            const canDeliver = request.allowedActions.includes("deliver");

            return (
              <Card key={request.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg">
                    <span>{request.listingTitle}</span>
                    <Badge
                      variant={sampleStatusBadgeVariant(request.status)}
                      className="capitalize"
                    >
                      {request.status.replace(/_/g, " ")}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-sm text-muted-foreground">
                    Requested {formatDate(request.createdAt)}
                  </div>

                  {request.buyerMessage && (
                    <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                      {request.buyerMessage}
                    </div>
                  )}

                  {request.shippingAddress && (
                    <div className="rounded-lg border p-3 text-sm">
                      <div className="font-medium">
                        {request.shippingAddress.name}
                      </div>
                      <div>{request.shippingAddress.address1}</div>
                      {request.shippingAddress.address2 && (
                        <div>{request.shippingAddress.address2}</div>
                      )}
                      <div>
                        {request.shippingAddress.city},{" "}
                        {request.shippingAddress.state}{" "}
                        {request.shippingAddress.zip}
                      </div>
                      {request.shippingAddress.phone && (
                        <div>{request.shippingAddress.phone}</div>
                      )}
                    </div>
                  )}

                  {(request.carrier || request.trackingNumber) && (
                    <div className="rounded-lg border p-3 text-sm">
                      {request.carrier && <div>Carrier: {request.carrier}</div>}
                      {request.trackingNumber && (
                        <div>Tracking: {request.trackingNumber}</div>
                      )}
                    </div>
                  )}

                  {request.allowedActions.length > 0 && (
                    <div className="space-y-3">
                      {canCancel && (
                        <div className="space-y-1.5">
                          <Label htmlFor={`buyer-sample-reason-${request.id}`}>
                            Cancellation note (optional)
                          </Label>
                          <Textarea
                            id={`buyer-sample-reason-${request.id}`}
                            value={reasons[request.id] ?? ""}
                            onChange={(event) =>
                              updateReason(request.id, event.target.value)
                            }
                            placeholder="Let the seller know why you're cancelling"
                            rows={2}
                            disabled={isCardPending}
                          />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {canCancel && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setCancelTarget({
                                requestId: request.id,
                                listingTitle: request.listingTitle,
                              })
                            }
                            disabled={isCardPending}
                          >
                            Cancel Request
                          </Button>
                        )}
                        {canDeliver && (
                          <Button
                            type="button"
                            onClick={() => runAction(request.id, "deliver")}
                            disabled={isCardPending}
                          >
                            {isCardPending && (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Mark Delivered
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !pendingRequestId) setCancelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel sample request?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel your sample request for &ldquo;
              {cancelTarget?.listingTitle}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!pendingRequestId}>
              Keep Request
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!!pendingRequestId}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (cancelTarget) {
                  void runAction(cancelTarget.requestId, "cancel");
                }
              }}
            >
              {pendingRequestId && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Cancel Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

