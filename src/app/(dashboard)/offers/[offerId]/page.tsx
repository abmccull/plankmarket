"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { OfferStatusBadge } from "@/components/offers/offer-status-badge";
import { OfferTimeline } from "@/components/offers/offer-timeline";
import { CounterOfferForm } from "@/components/offers/counter-offer-form";
import { QueryErrorState } from "@/components/ui/state-panel";
import { formatCurrency, formatSqFt, getErrorMessage } from "@/lib/utils";
import {
  ArrowLeft,
  ExternalLink,
  User,
  Loader2,
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  ShoppingCart,
  FileText,
  MessageSquare,
} from "lucide-react";
import { StarRating } from "@/components/shared/star-rating";
import { BuyerCrmPanel } from "@/components/crm/buyer-crm-panel";
import { toast } from "sonner";

export default function OfferDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuthStore();
  const offerId = params.offerId as string;

  const [showCounterForm, setShowCounterForm] = useState(false);
  const [showAcceptDialog, setShowAcceptDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showWithdrawDialog, setShowWithdrawDialog] = useState(false);
  const [rejectMessage, setRejectMessage] = useState("");

  const {
    data: offer,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = trpc.offer.getOfferById.useQuery({
    offerId,
  });

  const utils = trpc.useUtils();

  const counterMutation = trpc.offer.counterOffer.useMutation({
    onSuccess: () => {
      utils.offer.getOfferById.invalidate({ offerId });
      utils.offer.getMyOffers.invalidate();
    },
  });

  const acceptMutation = trpc.offer.acceptOffer.useMutation({
    onSuccess: () => {
      utils.offer.getOfferById.invalidate({ offerId });
      utils.offer.getMyOffers.invalidate();
    },
  });

  const rejectMutation = trpc.offer.rejectOffer.useMutation({
    onSuccess: () => {
      utils.offer.getOfferById.invalidate({ offerId });
      utils.offer.getMyOffers.invalidate();
    },
  });

  const withdrawMutation = trpc.offer.withdrawOffer.useMutation({
    onSuccess: () => {
      utils.offer.getOfferById.invalidate({ offerId });
      utils.offer.getMyOffers.invalidate();
    },
  });

  const messageConversationMutation =
    trpc.message.getOrCreateConversation.useMutation({
      onSuccess: (conversation) => {
        router.push(`/messages/${conversation.id}`);
      },
      onError: (error) => {
        toast.error(getErrorMessage(error, "Failed to open conversation"));
      },
    });

  const { data: buyerReputation } = trpc.review.getUserReputation.useQuery(
    { userId: offer?.buyerId ?? "" },
    { enabled: !!offer }
  );

  const { data: sellerReputation } = trpc.review.getUserReputation.useQuery(
    { userId: offer?.sellerId ?? "" },
    { enabled: !!offer }
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/offers">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Back to Offers
          </Link>
        </Button>
        <QueryErrorState
          title="We couldn't load this offer"
          description="Offer details couldn't be retrieved right now. Try again in a moment."
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      </div>
    );
  }

  if (!offer) {
    return (
      <div className="py-12 text-center">
        <h2 className="text-2xl font-bold">Offer Not Found</h2>
        <p className="mt-2 text-muted-foreground">
          This offer may have been removed or you don&apos;t have access to it.
        </p>
        <Button asChild className="mt-4">
          <Link href="/offers">Back to Offers</Link>
        </Button>
      </div>
    );
  }

  const isBuyer = offer.buyerId === user?.id;
  const isSeller = offer.sellerId === user?.id;
  const orderHref = offer.orderId
    ? isBuyer
      ? `/buyer/orders/${offer.orderId}`
      : `/seller/orders/${offer.orderId}`
    : null;
  const isYourTurn =
    offer.lastActorId &&
    offer.lastActorId !== user?.id &&
    (offer.status === "pending" || offer.status === "countered");

  const canAct =
    isYourTurn && (offer.status === "pending" || offer.status === "countered");
  const canWithdraw =
    isBuyer && (offer.status === "pending" || offer.status === "countered");

  // Determine current price
  const currentPrice = offer.counterPricePerSqFt ?? offer.offerPricePerSqFt;
  const currentTotal = currentPrice * offer.quantitySqFt;

  // Accepted offer checkout state
  const isAcceptedForBuyer = offer.status === "accepted" && isBuyer;
  const hasOrder = !!offer.orderId;

  const handleCounter = async (data: {
    pricePerSqFt: number;
    message?: string;
  }) => {
    try {
      await counterMutation.mutateAsync({
        offerId: offer.id,
        pricePerSqFt: data.pricePerSqFt,
        message: data.message,
      });
      setShowCounterForm(false);
      toast.success("Counter offer submitted");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to submit counter offer"));
    }
  };

  const handleAccept = async () => {
    try {
      await acceptMutation.mutateAsync({ offerId: offer.id });
      setShowAcceptDialog(false);
      toast.success(
        isBuyer
          ? "Offer accepted! Complete checkout below to secure this lot."
          : "Offer accepted. Waiting for buyer checkout."
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to accept offer"));
    }
  };

  const handleReject = async () => {
    try {
      await rejectMutation.mutateAsync({
        offerId: offer.id,
        message: rejectMessage || undefined,
      });
      setShowRejectDialog(false);
      setRejectMessage("");
      toast.success("Offer rejected");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to reject offer"));
    }
  };

  const handleWithdraw = async () => {
    try {
      await withdrawMutation.mutateAsync({ offerId: offer.id });
      setShowWithdrawDialog(false);
      toast.success("Offer withdrawn");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to withdraw offer"));
    }
  };

  const handleMessageCounterparty = () => {
    if (isBuyer) {
      messageConversationMutation.mutate({ listingId: offer.listingId });
    } else {
      router.push("/messages");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" aria-label="Back to offers">
            <Link href="/offers">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">Offer Details</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/listings/${offer.listing.id}`}
            className="flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            {offer.listing.title}
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
          <span className="text-muted-foreground">•</span>
          <OfferStatusBadge status={offer.status} />
          <span className="text-muted-foreground">•</span>
          <span className="text-sm text-muted-foreground">
            Round {offer.currentRound}
          </span>
        </div>
      </div>

      {/* Accepted offer banner for buyer */}
      {isAcceptedForBuyer && !hasOrder && (
        <div className="rounded-lg border-2 border-green-500 bg-green-50 p-4 dark:bg-green-950/30">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" aria-hidden="true" />
            <p className="font-semibold text-green-800 dark:text-green-300">
              Offer Accepted!
            </p>
          </div>
          <p className="mt-1 text-sm text-green-700 dark:text-green-400">
            Complete your purchase to secure this deal.
            {offer.expiresAt && (
              <>
                {" "}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Complete checkout by{" "}
                  {new Date(offer.expiresAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZoneName: "short",
                  })}
                </span>
              </>
            )}
          </p>
          <Button
            asChild
            className="mt-3 bg-green-600 text-white hover:bg-green-700"
          >
            <Link
              href={`/listings/${offer.listingId}/checkout?offerId=${offer.id}`}
            >
              <ShoppingCart className="mr-2 h-4 w-4" aria-hidden="true" />
              Complete Checkout
            </Link>
          </Button>
        </div>
      )}

      {/* Order link when checkout is complete */}
      {hasOrder && orderHref && (
        <div className="rounded-lg border bg-muted/30 p-4">
          <div className="flex items-center gap-2">
            <FileText
              className="h-5 w-5 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="font-medium">
              Order has been placed for this offer.
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="mt-2">
            <Link href={orderHref}>View Order</Link>
          </Button>
        </div>
      )}

      {/* Your turn banner */}
      {isYourTurn && (
        <div className="rounded-lg border-2 border-primary bg-primary/10 p-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-primary" aria-hidden="true" />
            <p className="font-semibold">It&apos;s your turn to respond</p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            You can accept, reject, or counter this offer.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main content - Timeline */}
        <div className="space-y-6 lg:col-span-2">
          {/* Parties */}
          <Card>
            <CardHeader>
              <CardTitle>Parties</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <User className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Buyer {isBuyer && "(You)"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {offer.buyer.displayName}
                    </p>
                    <ReputationBadge reputation={buyerReputation} />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/10">
                    <User
                      className="h-5 w-5 text-secondary"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Seller {isSeller && "(You)"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {offer.seller.displayName}
                    </p>
                    <ReputationBadge reputation={sellerReputation} />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Current Terms */}
          <Card>
            <CardHeader>
              <CardTitle>Current Terms</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Price per sq ft</span>
                  <span className="text-xl font-bold tabular-nums">
                    {formatCurrency(currentPrice)}/sq ft
                  </span>
                </div>
                {offer.listing.askPricePerSqFt != null && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Listing ask price
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatCurrency(offer.listing.askPricePerSqFt)}/sq ft
                    </span>
                  </div>
                )}
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Quantity</span>
                  <span className="font-semibold tabular-nums">
                    {formatSqFt(offer.quantitySqFt)}
                  </span>
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="text-lg font-medium">Total</span>
                  <span className="text-2xl font-bold tabular-nums">
                    {formatCurrency(currentTotal)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader>
              <CardTitle>Negotiation Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <OfferTimeline
                events={offer.events}
                currentUserId={user?.id || ""}
              />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar - Actions + CRM */}
        <div className="space-y-4">
          {/* Buyer CRM (seller only) */}
          {isSeller && <BuyerCrmPanel buyerId={offer.buyerId} />}

          <Card className="sticky top-20">
            <CardHeader>
              <CardTitle>Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canAct && !showCounterForm && (
                <>
                  <Button
                    type="button"
                    className="w-full"
                    onClick={() => setShowAcceptDialog(true)}
                    disabled={acceptMutation.isPending}
                  >
                    {acceptMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Accept Offer
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    onClick={() => setShowCounterForm(true)}
                  >
                    Submit Counter Offer
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => setShowRejectDialog(true)}
                    disabled={rejectMutation.isPending}
                  >
                    {rejectMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Reject Offer
                  </Button>
                </>
              )}

              {showCounterForm && (
                <div className="space-y-3">
                  <h4 className="font-semibold">Counter Offer</h4>
                  <CounterOfferForm
                    currentPricePerSqFt={currentPrice}
                    askPricePerSqFt={offer.listing.askPricePerSqFt ?? undefined}
                    quantitySqFt={offer.quantitySqFt}
                    onSubmit={handleCounter}
                    onCancel={() => setShowCounterForm(false)}
                    isLoading={counterMutation.isPending}
                  />
                </div>
              )}

              {canWithdraw && !showCounterForm && (
                <>
                  <Separator />
                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full"
                    onClick={() => setShowWithdrawDialog(true)}
                    disabled={withdrawMutation.isPending}
                  >
                    {withdrawMutation.isPending && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    <Ban className="mr-2 h-4 w-4" aria-hidden="true" />
                    Withdraw Offer
                  </Button>
                </>
              )}

              {/* Accepted offer: show checkout CTA in sidebar too */}
              {isAcceptedForBuyer && !hasOrder && !canAct && (
                <Button
                  asChild
                  className="w-full bg-green-600 text-white hover:bg-green-700"
                >
                  <Link
                    href={`/listings/${offer.listingId}/checkout?offerId=${offer.id}`}
                  >
                    <ShoppingCart className="mr-2 h-4 w-4" aria-hidden="true" />
                    Complete Checkout
                  </Link>
                </Button>
              )}

              {!canAct && !canWithdraw && !(isAcceptedForBuyer && !hasOrder) && (
                <div className="py-4 text-center text-sm text-muted-foreground">
                  {offer.status === "accepted" &&
                    "This offer has been accepted"}
                  {offer.status === "rejected" &&
                    "This offer has been rejected"}
                  {offer.status === "withdrawn" &&
                    "This offer has been withdrawn"}
                  {offer.status === "expired" && "This offer has expired"}
                  {(offer.status === "pending" ||
                    offer.status === "countered") &&
                    !isYourTurn &&
                    "Waiting for the other party to respond"}
                </div>
              )}

              {/* Order link in sidebar */}
              {hasOrder && orderHref && (
                <Button asChild variant="outline" className="w-full">
                  <Link href={orderHref}>
                    <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                    View Order
                  </Link>
                </Button>
              )}

              {(isBuyer || isSeller) && (
                <>
                  <Separator />
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleMessageCounterparty}
                    disabled={messageConversationMutation.isPending}
                  >
                    {messageConversationMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <MessageSquare
                        className="mr-2 h-4 w-4"
                        aria-hidden="true"
                      />
                    )}
                    {isBuyer ? "Message Seller" : "Message Counterparty"}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Accept dialog */}
      <AlertDialog
        open={showAcceptDialog}
        onOpenChange={(open) => {
          if (!acceptMutation.isPending) setShowAcceptDialog(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Accept this offer?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to accept this offer for{" "}
              {formatCurrency(currentPrice)}/sq ft (
              {formatSqFt(offer.quantitySqFt)} total:{" "}
              {formatCurrency(currentTotal)}). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acceptMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={acceptMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleAccept();
              }}
            >
              {acceptMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Accept Offer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject dialog */}
      <AlertDialog
        open={showRejectDialog}
        onOpenChange={(open) => {
          if (!rejectMutation.isPending) setShowRejectDialog(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject this offer?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to reject this offer? You can optionally
              provide a reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="rejectMessage">Reason (optional)</Label>
            <Textarea
              id="rejectMessage"
              placeholder="Explain why you're rejecting this offer..."
              rows={3}
              maxLength={500}
              value={rejectMessage}
              onChange={(e) => setRejectMessage(e.target.value)}
              disabled={rejectMutation.isPending}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rejectMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={rejectMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleReject();
              }}
            >
              {rejectMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Reject Offer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Withdraw dialog */}
      <AlertDialog
        open={showWithdrawDialog}
        onOpenChange={(open) => {
          if (!withdrawMutation.isPending) setShowWithdrawDialog(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Withdraw this offer?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to withdraw your offer? This action cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={withdrawMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={withdrawMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleWithdraw();
              }}
            >
              {withdrawMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Withdraw Offer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ReputationBadge({
  reputation,
}: {
  reputation:
    | {
        averageRating: number | null;
        reviewCount: number;
        completedTransactions: number;
      }
    | undefined;
}) {
  if (!reputation) return null;

  if (reputation.averageRating !== null) {
    return (
      <div className="mt-0.5 flex items-center gap-1">
        <StarRating value={reputation.averageRating} readonly size="sm" />
        <span className="text-xs text-muted-foreground">
          ({reputation.reviewCount})
          {reputation.completedTransactions > 0 &&
            ` · ${reputation.completedTransactions} txns`}
        </span>
      </div>
    );
  }

  if (reputation.completedTransactions > 0) {
    return (
      <p className="mt-0.5 text-xs text-muted-foreground">
        {reputation.completedTransactions} completed transaction
        {reputation.completedTransactions !== 1 ? "s" : ""}
      </p>
    );
  }

  return (
    <p className="mt-0.5 text-xs text-muted-foreground">
      New to PlankMarket
    </p>
  );
}
