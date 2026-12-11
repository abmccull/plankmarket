"use client";

import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StripeProvider } from "@/components/checkout/stripe-provider";
import { PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { cn, formatCurrency } from "@/lib/utils";
import { Loader2, Rocket, Star, Crown, Check, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import type { PromotionTier } from "@/types";
import { useProStatus } from "@/hooks/use-pro-status";
import { toast } from "sonner";

interface BoostModalProps {
  listingId: string;
  listingTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TIER_INFO: Record<
  PromotionTier,
  {
    label: string;
    icon: typeof Rocket;
    color: string;
    benefits: string[];
  }
> = {
  spotlight: {
    label: "Spotlight",
    icon: Rocket,
    color: "border-blue-500 bg-blue-50 dark:bg-blue-950/20",
    benefits: [
      "Search rank boost",
      '"Spotlight" badge on listing',
    ],
  },
  featured: {
    label: "Featured",
    icon: Star,
    color: "border-amber-500 bg-amber-50 dark:bg-amber-950/20",
    benefits: [
      "Higher search rank boost",
      '"Featured" badge on listing',
      "Homepage carousel placement",
    ],
  },
  premium: {
    label: "Premium",
    icon: Crown,
    color: "border-purple-500 bg-purple-50 dark:bg-purple-950/20",
    benefits: [
      "Highest search rank boost",
      '"Premium" badge on listing',
      "Homepage hero rotation",
      "Homepage carousel placement",
    ],
  },
};

const DURATIONS = [7, 14, 30] as const;

type ModalStep = "select" | "payment" | "success";

function PromotionPaymentForm({
  price,
  onSuccess,
}: {
  price: number;
  onSuccess: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!stripe || !elements) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const { error } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/seller/listings`,
        },
        redirect: "if_required",
      });

      if (error) {
        setErrorMessage(error.message || "An error occurred during payment processing.");
      } else {
        onSuccess();
      }
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-lg border bg-background p-4">
        <PaymentElement options={{ layout: "tabs" }} />
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {errorMessage}
        </div>
      )}

      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={!stripe || !elements || isProcessing}
      >
        {isProcessing ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Processing...
          </>
        ) : (
          `Pay ${formatCurrency(price)}`
        )}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Your payment is secured by Stripe. We never store your card details.
      </p>
    </form>
  );
}

export function BoostModal({
  listingId,
  listingTitle,
  open,
  onOpenChange,
}: BoostModalProps) {
  const [selectedTier, setSelectedTier] = useState<PromotionTier>("spotlight");
  const [selectedDuration, setSelectedDuration] = useState<7 | 14 | 30>(7);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<ModalStep>("select");
  const [clientSecret, setClientSecret] = useState<string | null>(null);

  const { isPro, availableCredit } = useProStatus();
  const { data: pricing } = trpc.promotion.getPricing.useQuery();
  const utils = trpc.useUtils();

  const invalidatePromotionQueries = () => {
    utils.promotion.getMyPromotions.invalidate();
    utils.promotion.getActiveForListing.invalidate({ listingId });
    utils.listing.getMyListings.invalidate();
    utils.subscription.getStatus.invalidate();
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep("select");
      setClientSecret(null);
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  const purchaseMutation = trpc.promotion.purchase.useMutation({
    onSuccess: (data) => {
      if (!data.clientSecret) {
        invalidatePromotionQueries();
        toast.success(
          `Your ${TIER_INFO[selectedTier].label} promotion is now live using promotion credits!`
        );
        handleClose(false);
        return;
      }
      setClientSecret(data.clientSecret);
      setStep("payment");
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const price = pricing?.[selectedTier]?.[selectedDuration] ?? 0;
  const dueAmount =
    isPro && availableCredit > 0 ? Math.max(0, price - availableCredit) : price;

  const handlePurchase = () => {
    setError(null);
    purchaseMutation.mutate({
      listingId,
      tier: selectedTier,
      durationDays: selectedDuration,
    });
  };

  const handlePaymentSuccess = () => {
    invalidatePromotionQueries();
    setStep("success");
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        {step === "select" && (
          <>
            <DialogHeader>
              <DialogTitle>Boost Your Listing</DialogTitle>
              <DialogDescription>
                Promote &ldquo;{listingTitle}&rdquo; to get more views and move
                inventory faster.
              </DialogDescription>
            </DialogHeader>

            {/* Tier Selection */}
            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Promotion tier">
              {(Object.keys(TIER_INFO) as PromotionTier[]).map((tier) => {
                const info = TIER_INFO[tier];
                const Icon = info.icon;
                const isSelected = selectedTier === tier;

                return (
                  <button
                    key={tier}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedTier(tier)}
                    className={cn(
                      "rounded-xl border-2 bg-card p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      isSelected
                        ? `${info.color} ring-2 ring-primary ring-offset-2`
                        : "hover:border-muted-foreground/50"
                    )}
                  >
                    <div className="mb-3 flex items-center gap-2">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      <span className="font-semibold">{info.label}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {info.benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-1.5 text-xs text-muted-foreground"
                        >
                          <Check className="mt-0.5 h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            {/* Duration Selection */}
            <div>
              <span className="mb-2 block text-sm font-medium">Duration</span>
              <div className="flex gap-2" role="group" aria-label="Promotion duration">
                {DURATIONS.map((days) => (
                  <Button
                    key={days}
                    type="button"
                    variant={selectedDuration === days ? "default" : "outline"}
                    size="sm"
                    aria-pressed={selectedDuration === days}
                    onClick={() => setSelectedDuration(days)}
                    className="flex-1"
                  >
                    {days} days
                    {pricing && (
                      <span className="ml-1 font-bold">
                        {formatCurrency(pricing[selectedTier]?.[days] ?? 0)}
                      </span>
                    )}
                  </Button>
                ))}
              </div>
            </div>

            {/* Price Summary */}
            <div className="rounded-lg border bg-muted/30 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-medium">
                    {TIER_INFO[selectedTier].label} &middot; {selectedDuration} days
                  </span>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Promotion starts immediately after payment
                  </p>
                </div>
                <div className="text-2xl font-bold text-primary">
                  {formatCurrency(dueAmount)}
                </div>
              </div>

              {/* Pro credit breakdown */}
              {isPro && availableCredit > 0 && price > 0 && (
                <div className="mt-3 space-y-1.5 border-t pt-3">
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    You have {formatCurrency(availableCredit)} in promotion credits
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Price</span>
                    <span>{formatCurrency(price)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
                    <span>Credit applied</span>
                    <span>-{formatCurrency(Math.min(availableCredit, price))}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>Due</span>
                    <span>{formatCurrency(dueAmount)}</span>
                  </div>
                  {availableCredit >= price && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Fully covered by promotion credits — no payment needed
                    </p>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handlePurchase}
                disabled={purchaseMutation.isPending || !price}
              >
                {purchaseMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isPro && availableCredit >= price && price > 0
                  ? "Use Promotion Credits"
                  : `Continue to Payment (${formatCurrency(dueAmount)})`}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "payment" && clientSecret && (
          <>
            <DialogHeader>
              <DialogTitle>Complete Payment</DialogTitle>
              <DialogDescription>
                {TIER_INFO[selectedTier].label} promotion &middot; {selectedDuration} days &middot; {formatCurrency(dueAmount)}
              </DialogDescription>
            </DialogHeader>

            <StripeProvider clientSecret={clientSecret}>
              <PromotionPaymentForm
                price={dueAmount}
                onSuccess={handlePaymentSuccess}
              />
            </StripeProvider>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-fit"
              onClick={() => {
                setStep("select");
                setClientSecret(null);
              }}
            >
              <ArrowLeft className="mr-1 h-3 w-3" aria-hidden="true" />
              Back to tier selection
            </Button>
          </>
        )}

        {step === "success" && (
          <div className="space-y-4 py-8 text-center">
            <CheckCircle2 className="mx-auto h-16 w-16 text-green-500" aria-hidden="true" />
            <div>
              <h3 className="text-lg font-semibold">Promotion Activated!</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Your {TIER_INFO[selectedTier].label} promotion for &ldquo;{listingTitle}&rdquo; is now live for {selectedDuration} days.
              </p>
            </div>
            <Button type="button" onClick={() => handleClose(false)}>Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
