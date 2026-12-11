"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export default function SellerSamplesPage() {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [carriers, setCarriers] = useState<Record<string, string>>({});
  const [trackingNumbers, setTrackingNumbers] = useState<
    Record<string, string>
  >({});
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    requestId: string;
    listingTitle: string;
    action: "decline" | "cancel";
  } | null>(null);

  const utils = trpc.useUtils();
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.sampleRequest.getSellerRequests.useQuery();
  const actOnRequest = trpc.sampleRequest.act.useMutation({
    onSuccess: async () => {
      await utils.sampleRequest.getSellerRequests.invalidate();
    },
  });

  const runAction = async (
    requestId: string,
    action: "approve" | "decline" | "cancel" | "ship",
  ) => {
    setPendingRequestId(requestId);
    try {
      await actOnRequest.mutateAsync({
        requestId,
        action,
        reason:
          reasons[requestId]?.trim() ||
          (action === "approve"
            ? "Seller approved the sample request"
            : action === "decline"
              ? "Seller declined the sample request"
              : action === "cancel"
                ? "Seller cancelled the sample request"
                : "Seller shipped the sample"),
        carrier: action === "ship" ? carriers[requestId]?.trim() : undefined,
        trackingNumber:
          action === "ship" ? trackingNumbers[requestId]?.trim() : undefined,
      });

      setConfirmTarget(null);
      toast.success(
        action === "approve"
          ? "Sample request approved"
          : action === "decline"
            ? "Sample request declined"
            : action === "cancel"
              ? "Sample request cancelled"
              : "Sample marked as shipped",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
    } finally {
      setPendingRequestId(null);
    }
  };

  const updateReason = (requestId: string, reason: string) => {
    setReasons((current) => ({ ...current, [requestId]: reason }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Samples</h1>
        <p className="mt-1 text-muted-foreground">
          Approve, decline, and fulfill direct sample requests from buyers.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <QueryErrorState
          title="We couldn't load sample requests"
          description="Check your connection and try reloading incoming sample requests."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : !data || data.length === 0 ? (
        <div className="rounded-lg border bg-muted/20 py-12 text-center">
          <PackageOpen className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="text-lg font-semibold">No sample requests yet</h3>
          <p className="mt-1 text-muted-foreground">
            Requests will appear here when buyers ask for samples on eligible
            listings.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((request) => {
            const isCardPending = pendingRequestId === request.id;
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

                  {request.shippingAddress ? (
                    <div className="rounded-lg border p-3 text-sm">
                      <div className="mb-1 font-medium">
                        Approved shipping address
                      </div>
                      <div>{request.shippingAddress.name}</div>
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
                  ) : (
                    <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                      Buyer shipping address stays hidden until you approve the
                      request and the buyer has explicitly consented to share
                      it.
                    </div>
                  )}

                  {(request.carrier || request.trackingNumber) && (
                    <div className="rounded-lg border p-3 text-sm">
                      {request.carrier && (
                        <div>Carrier: {request.carrier}</div>
                      )}
                      {request.trackingNumber && (
                        <div>Tracking: {request.trackingNumber}</div>
                      )}
                    </div>
                  )}

                  {request.allowedActions.length > 0 && (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`sample-reason-${request.id}`}>
                          Status note (optional)
                        </Label>
                        <Textarea
                          id={`sample-reason-${request.id}`}
                          value={reasons[request.id] ?? ""}
                          onChange={(event) =>
                            updateReason(request.id, event.target.value)
                          }
                          placeholder="Add context for approving, declining, or shipping this sample"
                          rows={2}
                          disabled={isCardPending}
                        />
                      </div>

                      {request.allowedActions.includes("ship") && (
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor={`sample-carrier-${request.id}`}>
                              Carrier
                            </Label>
                            <Input
                              id={`sample-carrier-${request.id}`}
                              value={carriers[request.id] ?? ""}
                              onChange={(event) =>
                                setCarriers((current) => ({
                                  ...current,
                                  [request.id]: event.target.value,
                                }))
                              }
                              placeholder="e.g., UPS, FedEx, USPS"
                              disabled={isCardPending}
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor={`sample-tracking-${request.id}`}>
                              Tracking number (optional)
                            </Label>
                            <Input
                              id={`sample-tracking-${request.id}`}
                              value={trackingNumbers[request.id] ?? ""}
                              onChange={(event) =>
                                setTrackingNumbers((current) => ({
                                  ...current,
                                  [request.id]: event.target.value,
                                }))
                              }
                              placeholder="Enter tracking number"
                              disabled={isCardPending}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {request.allowedActions.includes("approve") && (
                          <Button
                            type="button"
                            onClick={() => runAction(request.id, "approve")}
                            disabled={isCardPending}
                          >
                            {isCardPending && (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Approve
                          </Button>
                        )}
                        {request.allowedActions.includes("decline") && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setConfirmTarget({
                                requestId: request.id,
                                listingTitle: request.listingTitle,
                                action: "decline",
                              })
                            }
                            disabled={isCardPending}
                          >
                            Decline
                          </Button>
                        )}
                        {request.allowedActions.includes("cancel") && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setConfirmTarget({
                                requestId: request.id,
                                listingTitle: request.listingTitle,
                                action: "cancel",
                              })
                            }
                            disabled={isCardPending}
                          >
                            Cancel
                          </Button>
                        )}
                        {request.allowedActions.includes("ship") && (
                          <Button
                            type="button"
                            onClick={() => runAction(request.id, "ship")}
                            disabled={isCardPending}
                          >
                            {isCardPending && (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Mark Shipped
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
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open && !pendingRequestId) setConfirmTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmTarget?.action === "decline"
                ? "Decline sample request?"
                : "Cancel sample request?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to {confirmTarget?.action} the sample
              request for &ldquo;{confirmTarget?.listingTitle}&rdquo;? The buyer
              will be notified.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!pendingRequestId}>
              Go Back
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!!pendingRequestId}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (confirmTarget) {
                  void runAction(confirmTarget.requestId, confirmTarget.action);
                }
              }}
            >
              {pendingRequestId && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {confirmTarget?.action === "decline"
                ? "Confirm Decline"
                : "Confirm Cancel"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

