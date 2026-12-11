"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/state-panel";
import { Separator } from "@/components/ui/separator";
import { OrderStatusBadge } from "@/components/dashboard/status-badge";
import { formatCurrency, formatSqFt, formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Loader2,
  Package,
  MapPin,
  Truck,
  Store,
  Star,
} from "lucide-react";
import { OrderRecoveryPanel } from "@/components/shipping/order-recovery-panel";
import TrackingTimeline from "@/components/shipping/tracking-timeline";
import { LeaveReviewForm } from "@/components/reviews/leave-review-form";
import { ReviewCard } from "@/components/shared/review-card";
import type { OrderStatus } from "@/types";
import { TransactionTimeline } from "@/components/marketplace/transaction-timeline";
import { BuyerClaimCard } from "@/components/disputes/buyer-claim-card";

export default function BuyerOrderDetailPage() {
  const params = useParams();
  const orderId = params.id as string;

  const {
    data: order,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = trpc.order.getById.useQuery({
    id: orderId,
  });

  const { data: orderReviews } = trpc.review.getByOrder.useQuery(
    { orderId },
    { enabled: !!order && order.status === "delivered" }
  );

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
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/buyer/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to My Orders
          </Link>
        </Button>
        <QueryErrorState
          title="We couldn't load this order"
          description="Check your connection and try loading your order details again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          secondaryAction={{ label: "Back to My Orders", href: "/buyer/orders" }}
        />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12 space-y-4">
        <h1 className="text-2xl font-bold">Order Not Found</h1>
        <Button variant="outline" asChild>
          <Link href="/buyer/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to My Orders
          </Link>
        </Button>
      </div>
    );
  }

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
          <Link href="/buyer/orders">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to My Orders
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
                Buyer marketplace fee
              </span>
              <span>{formatCurrency(order.buyerFee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sales tax</span>
              <span>{formatCurrency(order.taxAmount)}</span>
            </div>
            {order.taxStatus === "committed" && (
              <p className="text-xs text-muted-foreground">
                Stripe Tax transaction recorded for this order.
              </p>
            )}
            {order.taxStatus === "reconciliation_required" && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Tax reporting is under manual reconciliation. Your charged
                total remains the persisted order total shown below.
              </p>
            )}
            {order.shippingPrice != null &&
              order.shippingPrice > 0 &&
              (order.sellerFreightContribution > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Full freight charge
                    </span>
                    <span>{formatCurrency(order.shippingPrice)}</span>
                  </div>
                  <div className="flex justify-between text-green-700 dark:text-green-400">
                    <span>Seller shipping credit</span>
                    <span>
                      -{formatCurrency(order.sellerFreightContribution)}
                    </span>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Buyer shipping</span>
                    <span>{formatCurrency(order.buyerFreightCharge)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Buyer shipping</span>
                  <span>{formatCurrency(order.buyerFreightCharge)}</span>
                </div>
              ))}
            <Separator />
            <div className="flex justify-between font-semibold">
              <span>Total</span>
              <span className="text-primary">
                {formatCurrency(order.totalPrice)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Shipping & Tracking */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Shipping
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <h4 className="font-medium mb-1">Delivery Address</h4>
              <p>{order.shippingName}</p>
              <p className="text-muted-foreground">{order.shippingAddress}</p>
              <p className="text-muted-foreground">
                {order.shippingCity}, {order.shippingState}{" "}
                {order.shippingZip}
              </p>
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
                    Tracking Information
                  </h4>
                  <p className="font-mono">{order.trackingNumber}</p>
                  {order.carrier && (
                    <p className="text-muted-foreground">{order.carrier}</p>
                  )}
                </div>
              </>
            )}

            <Separator />
            <div>
              <h4 className="font-medium flex items-center gap-1 mb-1">
                <Store className="h-3 w-3" />
                Seller
              </h4>
              <p>{order.seller.name}</p>
              <p className="text-muted-foreground">
                {order.seller.businessName}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Shipment Tracking (Priority1 orders) */}
      <OrderRecoveryPanel orderId={orderId} orderStatus={order.status} />
      {order.selectedQuoteId && <TrackingTimeline orderId={orderId} />}

      <TransactionTimeline order={order} audience="buyer" />
      <BuyerClaimCard orderId={orderId} />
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
            {buyerReview ? (
              <div>
                <p className="text-sm font-medium mb-2">Your Review</p>
                <ReviewCard
                  reviewerName="You"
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
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium mb-2">
                  Leave a Review for the Seller
                </p>
                <LeaveReviewForm
                  orderId={orderId}
                  direction="buyer_to_seller"
                />
              </div>
            )}

            {/* Seller's review of buyer */}
            {orderReviews?.sellerToBuyer && (
              <div>
                <Separator className="mb-4" />
                <p className="text-sm font-medium mb-2">
                  Seller&apos;s Review of You
                </p>
                <ReviewCard
                  reviewerName="Seller"
                  date={new Date(orderReviews.sellerToBuyer.createdAt)}
                  rating={orderReviews.sellerToBuyer.rating}
                  title={orderReviews.sellerToBuyer.title ?? undefined}
                  comment={orderReviews.sellerToBuyer.comment ?? ""}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

