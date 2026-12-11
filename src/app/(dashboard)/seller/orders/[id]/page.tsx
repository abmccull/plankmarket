"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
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
import { QueryErrorState } from "@/components/ui/state-panel";
import { Separator } from "@/components/ui/separator";
import { OrderStatusBadge } from "@/components/dashboard/status-badge";
import {
  formatCurrency,
  formatSqFt,
  formatDate,
} from "@/lib/utils";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Package, Truck, MapPin, User, Star } from "lucide-react";
import { OrderRecoveryPanel } from "@/components/shipping/order-recovery-panel";
import TrackingTimeline from "@/components/shipping/tracking-timeline";
import { LeaveReviewForm } from "@/components/reviews/leave-review-form";
import { ReviewCard } from "@/components/shared/review-card";
import { BuyerCrmPanel } from "@/components/crm/buyer-crm-panel";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import type { OrderStatus } from "@/types";
import { TransactionTimeline } from "@/components/marketplace/transaction-timeline";

export default function SellerOrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const utils = trpc.useUtils();

  const { data: order, isLoading, isError, isFetching, refetch } =
    trpc.order.getById.useQuery({
      id: orderId,
    });

  const { data: orderReviews } = trpc.review.getByOrder.useQuery(
    { orderId },
    { enabled: !!order && order.status === "delivered" }
  );

  const [responseText, setResponseText] = useState("");
  const respondMutation = trpc.review.respond.useMutation({
    onSuccess: () => {
      toast.success("Response submitted");
      setResponseText("");
      utils.review.getByOrder.invalidate({ orderId });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const updateStatus = trpc.order.updateStatus.useMutation();

  const handleUpdateStatus = async (
    status: "confirmed" | "processing" | "shipped" | "delivered" | "cancelled",
  ) => {
    try {
      await updateStatus.mutateAsync({
        orderId,
        status,
        trackingNumber: trackingNumber || undefined,
        carrier: carrier || undefined,
      });
      toast.success(`Order marked as ${status}`);
      setCancelDialogOpen(false);
      await Promise.all([
        utils.order.getById.invalidate({ id: orderId }),
        utils.order.getSellerOrders.invalidate(),
        utils.order.getSellerOrderStats.invalidate(),
        utils.shipping.getRecovery.invalidate({ orderId }),
      ]);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to update";
      toast.error(message);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-4xl space-y-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/seller/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
        <QueryErrorState
          title="We couldn't load this order"
          description="Check your connection and try loading the order details again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          secondaryAction={{ label: "Back to Orders", href: "/seller/orders" }}
        />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12 space-y-4">
        <h1 className="text-2xl font-bold">Order Not Found</h1>
        <Button variant="outline" asChild>
          <Link href="/seller/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
      </div>
    );
  }

  const paymentCaptured =
    order.paymentStatus === "succeeded" ||
    order.paymentStatus === "partially_refunded";
  const canSellerCancel = !paymentCaptured;

  const showManualTracking =
    !order.selectedQuoteId &&
    (order.status === "pending" || order.status === "confirmed");
  const showConfirm = order.status === "pending" && paymentCaptured;
  const showMarkShipped =
    !order.selectedQuoteId &&
    (order.status === "confirmed" || order.status === "processing");
  const showMarkDelivered =
    !order.selectedQuoteId && order.status === "shipped";
  const showCancel =
    canSellerCancel &&
    order.status !== "cancelled" &&
    order.status !== "delivered";
  const hasUpdateActions =
    order.status !== "delivered" &&
    order.status !== "cancelled" &&
    (showManualTracking ||
      showConfirm ||
      showMarkShipped ||
      showMarkDelivered ||
      showCancel);

  const buyerReview = orderReviews?.buyerToSeller;
  const hasSubRatings = Boolean(
    buyerReview &&
      (buyerReview.communicationRating != null ||
        buyerReview.accuracyRating != null ||
        buyerReview.shippingRating != null),
  );

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/seller/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">Order {order.orderNumber}</h1>
            <p className="text-muted-foreground text-sm">
              Placed on {formatDate(order.createdAt)}
            </p>
          </div>
          <OrderStatusBadge status={order.status as OrderStatus} />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Order Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Package className="h-5 w-5" />
              Order Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground shrink-0">Listing</span>
              <Link
                href={`/listings/${order.listingId}`}
                className="font-medium text-right max-w-[220px] truncate text-primary hover:underline underline-offset-4"
              >
                {order.listing.title}
              </Link>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Quantity</span>
              <span>{formatSqFt(order.quantitySqFt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Price / Sq Ft</span>
              <span>{formatCurrency(order.pricePerSqFt)}</span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Seller marketplace fee
              </span>
              <span className="text-destructive">
                -{formatCurrency(order.sellerFinancials?.sellerFee ?? 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                Payment processing
              </span>
              <span className="text-destructive">
                -
                {formatCurrency(
                  order.sellerFinancials?.sellerStripeFee ?? 0,
                )}
              </span>
            </div>
            {order.shippingPrice != null && order.shippingPrice > 0 ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Full freight charge
                  </span>
                  <span className="text-muted-foreground">
                    {formatCurrency(order.shippingPrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Buyer shipping</span>
                  <span className="text-muted-foreground">
                    {formatCurrency(order.buyerFreightCharge)}
                  </span>
                </div>
              </>
            ) : null}
            {order.sellerFreightContribution > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Seller shipping contribution
                </span>
                <span className="text-destructive">
                  -{formatCurrency(order.sellerFreightContribution)}
                </span>
              </div>
            ) : null}
            <Separator />
            <div className="flex justify-between font-semibold">
              <span>Net payout</span>
              <span className="text-primary">
                {formatCurrency(order.sellerFinancials?.sellerPayout ?? 0)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Buyer & Shipping */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Shipping Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <h4 className="font-medium flex items-center gap-1 mb-1">
                <User className="h-3 w-3" />
                Buyer
              </h4>
              <p>{order.buyer.name}</p>
              <p className="text-muted-foreground">
                {order.buyer.businessName}
              </p>
              <p className="text-muted-foreground">{order.buyer.email}</p>
            </div>
            <Separator />
            <div>
              <h4 className="font-medium mb-1">Ship To</h4>
              {order.shippingAddress ? (
                <>
                  <p>{order.shippingName}</p>
                  <p className="text-muted-foreground">{order.shippingAddress}</p>
                  <p className="text-muted-foreground">
                    {order.shippingCity}, {order.shippingState}{" "}
                    {order.shippingZip}
                  </p>
                  {order.shippingPhone && (
                    <p className="text-muted-foreground">{order.shippingPhone}</p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">
                  Delivery details are revealed after payment confirmation.
                </p>
              )}
            </div>
            {order.selectedCarrier && (
              <>
                <Separator />
                <div>
                  <h4 className="font-medium flex items-center gap-1 mb-1">
                    <Truck className="h-3 w-3" />
                    Carrier
                  </h4>
                  <p>{order.selectedCarrier}</p>
                  {order.estimatedTransitDays && (
                    <p className="text-muted-foreground">
                      Est. {order.estimatedTransitDays} business days
                    </p>
                  )}
                </div>
              </>
            )}

            {!order.selectedQuoteId && order.trackingNumber && (
              <>
                <Separator />
                <div>
                  <h4 className="font-medium flex items-center gap-1 mb-1">
                    <Truck className="h-3 w-3" />
                    Tracking
                  </h4>
                  <p>{order.trackingNumber}</p>
                  {order.carrier && (
                    <p className="text-muted-foreground">{order.carrier}</p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Buyer CRM */}
      <BuyerCrmPanel buyerId={order.buyerId} />

      {/* Shipment Tracking (Priority1 orders) */}
      <OrderRecoveryPanel orderId={orderId} orderStatus={order.status} />
      {order.selectedQuoteId && <TrackingTimeline orderId={orderId} />}

      <TransactionTimeline order={order} audience="seller" />

      {/* Actions */}
      {hasUpdateActions && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Update Order</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Manual tracking fields only for legacy (non-Priority1) orders */}
            {showManualTracking && (
              <div className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="tracking-number" className="text-xs">
                      Tracking Number
                    </Label>
                    <Input
                      id="tracking-number"
                      placeholder="Enter tracking number"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      disabled={updateStatus.isPending}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="carrier-name" className="text-xs">
                      Carrier
                    </Label>
                    <Input
                      id="carrier-name"
                      placeholder="e.g., FedEx Freight"
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      disabled={updateStatus.isPending}
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {showConfirm && (
                <Button
                  type="button"
                  disabled={updateStatus.isPending}
                  onClick={() => handleUpdateStatus("confirmed")}
                >
                  {updateStatus.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirm Order
                </Button>
              )}
              {/* Manual shipping/delivery only for legacy orders */}
              {showMarkShipped && (
                <Button
                  type="button"
                  disabled={updateStatus.isPending}
                  onClick={() => handleUpdateStatus("shipped")}
                >
                  {updateStatus.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Mark as Shipped
                </Button>
              )}
              {showMarkDelivered && (
                <Button
                  type="button"
                  disabled={updateStatus.isPending}
                  onClick={() => handleUpdateStatus("delivered")}
                >
                  {updateStatus.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Mark as Delivered
                </Button>
              )}
              {showCancel && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={updateStatus.isPending}
                  onClick={() => setCancelDialogOpen(true)}
                >
                  Cancel Order
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
            <AlertDialogDescription>
              This will cancel order {order.orderNumber} and release the
              reserved inventory back to your listing. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateStatus.isPending}>
              Keep Order
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={updateStatus.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleUpdateStatus("cancelled");
              }}
            >
              {updateStatus.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm Cancellation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reviews Section */}
      {order.status === "delivered" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Star className="h-5 w-5" />
              Reviews
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Buyer's review of seller */}
            {buyerReview && (
              <div>
                <p className="text-sm font-medium mb-2">Buyer&apos;s Review</p>
                <ReviewCard
                  reviewerName="Buyer"
                  date={new Date(buyerReview.createdAt)}
                  rating={buyerReview.rating}
                  title={buyerReview.title ?? undefined}
                  comment={buyerReview.comment ?? ""}
                  subRatings={
                    hasSubRatings
                      ? {
                          communication:
                            buyerReview.communicationRating ?? undefined,
                          accuracy: buyerReview.accuracyRating ?? undefined,
                          shipping: buyerReview.shippingRating ?? undefined,
                        }
                      : undefined
                  }
                  sellerResponse={
                    buyerReview.sellerResponse
                      ? {
                          message: buyerReview.sellerResponse,
                          date: new Date(
                            buyerReview.sellerRespondedAt ??
                              buyerReview.createdAt,
                          ),
                        }
                      : undefined
                  }
                />
                {/* Respond form */}
                {!buyerReview.sellerResponse && (
                  <div className="mt-3 space-y-2">
                    <Label
                      htmlFor="review-response"
                      className="text-sm font-medium"
                    >
                      Respond to this review
                    </Label>
                    <Textarea
                      id="review-response"
                      placeholder="Write your response..."
                      value={responseText}
                      onChange={(e) => setResponseText(e.target.value)}
                      maxLength={2000}
                      rows={2}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        !responseText.trim() || respondMutation.isPending
                      }
                      onClick={() =>
                        respondMutation.mutate({
                          reviewId: buyerReview.id,
                          sellerResponse: responseText,
                        })
                      }
                    >
                      {respondMutation.isPending && (
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                      )}
                      Submit Response
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Seller's review of buyer */}
            <div>
              {buyerReview && <Separator className="mb-4" />}
              {orderReviews?.sellerToBuyer ? (
                <>
                  <p className="text-sm font-medium mb-2">
                    Your Review of the Buyer
                  </p>
                  <ReviewCard
                    reviewerName="You"
                    date={new Date(orderReviews.sellerToBuyer.createdAt)}
                    rating={orderReviews.sellerToBuyer.rating}
                    title={orderReviews.sellerToBuyer.title ?? undefined}
                    comment={orderReviews.sellerToBuyer.comment ?? ""}
                  />
                </>
              ) : (
                <>
                  <p className="text-sm font-medium mb-2">Rate the Buyer</p>
                  <LeaveReviewForm
                    orderId={orderId}
                    direction="seller_to_buyer"
                  />
                </>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

