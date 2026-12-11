"use client";

import { Suspense, useState, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createOrderSchema, type CreateOrderInput } from "@/lib/validators/order";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  formatCurrency,
  formatSqFt,
} from "@/lib/utils";
import {
  BUYER_MARKETPLACE_FEE_PERCENT,
  calculateOrderFees,
} from "@/lib/fees";
import { resolveListingUnitPrice } from "@/lib/listing-pricing";
import { toast } from "sonner";
import { ArrowLeft, Loader2, ShieldCheck, Package, Check, Truck, CheckCircle2, Clock } from "lucide-react";
import { StripeProvider } from "@/components/checkout/stripe-provider";
import { StripePaymentForm } from "@/components/checkout/stripe-payment-form";
import ShippingQuoteSelector, {
  type SelectedShippingQuote,
} from "@/components/checkout/shipping-quote-selector";
import Image from "next/image";
import { checkoutAttemptKey, readCheckoutAttempt, persistCheckoutAttempt, type CheckoutAttempt } from "@/lib/checkout-attempt";

type CheckoutStep = "address" | "shipping" | "payment";
type SavedAddressOption = "new" | string; // "new" or address id
interface AuthoritativeOrderTax {
  amount: number;
  total: number;
  status: string;
  liability: string;
  jurisdictions: Array<{
    state: string | null;
    ratePercent: string;
    taxabilityReason: string;
  }>;
}

const STEPS: { key: CheckoutStep; label: string }[] = [
  { key: "address", label: "Address" },
  { key: "shipping", label: "Shipping" },
  { key: "payment", label: "Payment" },
];

function CheckoutPageContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const listingId = params.id as string;
  const offerId = searchParams.get("offerId");

  const { isAuthenticated, isLoading: isAuthLoading } = useAuthStore();
  const { data: buyer, isError: isProfileError } = trpc.auth.getProfile.useQuery(
    undefined,
    { retry: false },
  );
  const needsAuthRedirect =
    isProfileError || (!isAuthLoading && !isAuthenticated && !buyer);

  useEffect(() => {
    if (!needsAuthRedirect) return;
    const redirectPath = offerId
      ? `/listings/${encodeURIComponent(listingId)}/checkout?offerId=${encodeURIComponent(offerId)}`
      : `/listings/${encodeURIComponent(listingId)}/checkout`;
    router.replace(`/login?redirect=${encodeURIComponent(redirectPath)}`);
  }, [needsAuthRedirect, listingId, offerId, router]);

  const [attempt, setAttempt] = useState<CheckoutAttempt | null>(null);
  const [attemptReady, setAttemptReady] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const attemptKey = buyer ? checkoutAttemptKey(buyer.id, listingId, offerId) : null;

  useEffect(() => {
    setAttemptReady(false);
    setAttempt(null);
    setClientSecret(null);
    setOrderId(null);
    if (!attemptKey) return;
    try {
      setAttempt(readCheckoutAttempt(window.sessionStorage, attemptKey));
      setRecoveryError(null);
    } catch {
      setRecoveryError("We could not read your saved checkout. Open your orders to verify any reservation before starting again.");
    }
    setAttemptReady(true);
  }, [attemptKey]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState<CheckoutStep>("address");
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [selectedQuote, setSelectedQuote] = useState<SelectedShippingQuote | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<SavedAddressOption>("new");
  const [authoritativeTax, setAuthoritativeTax] =
    useState<AuthoritativeOrderTax | null>(null);
  const [liftgateDelivery, setLiftgateDelivery] = useState(false);
  const [residentialDelivery, setResidentialDelivery] = useState(false);
  const [appointmentDelivery, setAppointmentDelivery] = useState(false);

  const { data: listing, isLoading } = trpc.listing.getById.useQuery({
    id: listingId,
  });
  const resolvedListingId = listing?.id ?? listingId;
  const {
    data: purchaseConfig,
    isLoading: isPurchaseConfigLoading,
    isError: isPurchaseConfigError,
  } = trpc.listing.getPurchaseConfig.useQuery(
    { listingId: resolvedListingId },
    { enabled: !!resolvedListingId },
  );

  // Fetch offer details when offerId is present
  const { data: offer, isLoading: isOfferLoading } = trpc.offer.getOfferById.useQuery(
    { offerId: offerId! },
    { enabled: !!offerId }
  );

  // Check seller payment readiness
  useEffect(() => {
    if (!attemptReady || attempt || recoveryError) return;
    if (listing?.seller && !listing.seller.stripeOnboardingComplete) {
      toast.error("This seller hasn't set up payment processing yet.");
      router.push(`/listings/${listingId}`);
    }
  }, [listing, listingId, router, attemptReady, attempt, recoveryError]);

  // Validate offer status and expiry when offer data loads
  useEffect(() => {
    if (!attemptReady || attempt || recoveryError || !offerId || !offer) return;

    if (offer.status !== "accepted") {
      toast.error("This offer is no longer available for checkout.");
      router.push(`/offers/${offerId}`);
      return;
    }

    if (offer.expiresAt && new Date(offer.expiresAt) < new Date()) {
      toast.error("This offer has expired.");
      router.push(`/offers/${offerId}`);
    }
  }, [offer, offerId, router, attemptReady, attempt, recoveryError]);

  const abandonCheckout = trpc.order.abandonCheckout.useMutation();
  const createOrder = trpc.order.create.useMutation();
  const createOrderFromOffer = trpc.order.createFromOffer.useMutation();
  const createPaymentIntent = trpc.payment.createPaymentIntent.useMutation();

  const {
    register,
    watch,
    trigger,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<CreateOrderInput>({
    resolver: zodResolver(createOrderSchema),
    defaultValues: {
      listingId: resolvedListingId,
      quantitySqFt: 0,
    },
  });

  // Determine offer-based overrides
  const isOfferCheckout = !!offerId && !!offer;
  const offerPrice = offer
    ? (offer.counterPricePerSqFt ?? offer.offerPricePerSqFt)
    : null;
  const offerQuantity = offer?.quantitySqFt ?? null;

  // Set listing ID and initial quantity without wiping saved-address fields
  useEffect(() => {
    if (listing) {
      const quantity = offerQuantity ?? listing.totalSqFt;
      setValue("listingId", listing.id);
      setValue("quantitySqFt", quantity);
    }
  }, [listing, setValue, offerQuantity]);

  // Fetch saved addresses
  const { data: savedAddresses } = trpc.shippingAddress.list.useQuery();

  // Pre-select default address when addresses load
  useEffect(() => {
    if (savedAddresses && savedAddresses.length > 0) {
      const defaultAddr = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
      if (defaultAddr) {
        setSelectedAddressId(defaultAddr.id);
        setValue("shippingName", defaultAddr.name);
        setValue("shippingAddress", defaultAddr.address);
        setValue("shippingCity", defaultAddr.city);
        setValue("shippingState", defaultAddr.state);
        setValue("shippingZip", defaultAddr.zip);
        if (defaultAddr.phone) setValue("shippingPhone", defaultAddr.phone);
      }
    }
  }, [savedAddresses, setValue]);

  const handleAddressSelect = (addressId: SavedAddressOption) => {
    setSelectedAddressId(addressId);
    if (addressId === "new") {
      setValue("shippingName", "");
      setValue("shippingAddress", "");
      setValue("shippingCity", "");
      setValue("shippingState", "");
      setValue("shippingZip", "");
      setValue("shippingPhone", "");
      return;
    }
    const addr = savedAddresses?.find((a) => a.id === addressId);
    if (addr) {
      setValue("shippingName", addr.name);
      setValue("shippingAddress", addr.address);
      setValue("shippingCity", addr.city);
      setValue("shippingState", addr.state);
      setValue("shippingZip", addr.zip);
      if (addr.phone) setValue("shippingPhone", addr.phone);
    }
  };

  const quantitySqFt = watch("quantitySqFt") || (isOfferCheckout ? offerQuantity : null) || listing?.totalSqFt || 0;
  const shippingState = watch("shippingState") || "";
  const shippingZip = watch("shippingZip") || "";

  const handleAccessorialToggle = (
    setter: Dispatch<SetStateAction<boolean>>,
    checked: boolean,
  ) => {
    setSelectedQuote(null);
    setter(checked);
  };

  const directPurchasePricing =
    !isOfferCheckout && listing
      ? resolveListingUnitPrice({
          baseUnitPrice: listing.buyNowPrice ?? listing.askPricePerSqFt,
          availableQuantity: listing.totalSqFt,
          requestedQuantity: quantitySqFt,
          fullLotOnly: purchaseConfig?.fullLotOnly ?? true,
          partialQuantityMarkupPercent:
            purchaseConfig?.partialQuantityMarkupPercent ?? null,
        })
      : null;

  // Handle "Continue to Shipping" — validate address fields
  const handleContinueToShipping = async () => {
    const isValid = await trigger([
      "quantitySqFt",
      "shippingName",
      "shippingAddress",
      "shippingCity",
      "shippingState",
      "shippingZip",
    ]);
    if (!isValid) return;

    if (directPurchasePricing && !directPurchasePricing.purchaseAllowed) {
      toast.error("This seller currently sells this listing only as a full lot.");
      return;
    }

    if (
      purchaseConfig?.sellingTerritoryMode === "allowed_states" &&
      purchaseConfig.allowedDestinationStates.length > 0 &&
      shippingState.trim().length > 0 &&
      !purchaseConfig.allowedDestinationStates.includes(
        shippingState.trim().toUpperCase(),
      )
    ) {
      toast.error(
        `This seller currently sells only into ${purchaseConfig.allowedDestinationStates.join(", ")}.`,
      );
      return;
    }

    // Always re-select freight after address step so totals match destination.
    setSelectedQuote(null);
    setCurrentStep("shipping");
  };

  // Replays always submit the exact saved payload and request ID. A payment
  // preparation failure therefore never creates a second reservation.
  const resumeAttempt = async (saved: CheckoutAttempt) => {
    const order = saved.mode === "offer"
      ? await createOrderFromOffer.mutateAsync(saved.input)
      : await createOrder.mutateAsync(saved.input);
    setOrderId(order.id);
    setAuthoritativeTax({
      amount: Number(order.taxAmount), total: Number(order.totalPrice),
      status: order.taxStatus, liability: order.taxLiability,
      jurisdictions: order.taxJurisdictionSummary,
    });
    if (order.status !== "pending" || !["pending", "failed"].includes(order.paymentStatus ?? "pending")) {
      // Processing/captured payments are never cancelled or retried as a new
      // order. The order page reads their authoritative current status.
      if (attemptKey && ["cancelled", "refunded"].includes(order.status)) {
        window.sessionStorage.removeItem(attemptKey);
      }
      router.push(`/buyer/orders/${order.id}`);
      return;
    }
    const payment = await createPaymentIntent.mutateAsync({ orderId: order.id });
    if (!payment.clientSecret) throw new Error("Payment is not ready. Resume this order to try again.");
    setClientSecret(payment.clientSecret);
    setCurrentStep("payment");
  };

  const handleContinueToPayment = async () => {
    if (submittingRef.current) return;
    if (!attemptKey || !attemptReady) return;
    if (!attempt && !selectedQuote) {
      toast.error("Please select a shipping option to continue.");
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      let saved = attempt;
      if (!saved) {
        const formData = getValues();
        const shippingQuoteFields = {
          requestId: crypto.randomUUID(),
          selectedQuoteToken: selectedQuote!.quoteToken,
          selectedQuoteId: String(selectedQuote!.quoteId),
          selectedCarrier: selectedQuote!.carrierName,
          shippingPrice: selectedQuote!.shippingPrice,
          estimatedTransitDays: selectedQuote!.transitDays,
          quoteExpiresAt: selectedQuote!.quoteExpiresAt,
        };
        const candidate: CheckoutAttempt = isOfferCheckout
          ? { mode: "offer", input: {
              offerId: offerId!, shippingName: formData.shippingName,
              shippingAddress: formData.shippingAddress, shippingCity: formData.shippingCity,
              shippingState: formData.shippingState, shippingZip: formData.shippingZip,
              shippingPhone: formData.shippingPhone, ...shippingQuoteFields,
            } }
          : {
              mode: "direct",
              input: {
                ...formData,
                listingId: resolvedListingId,
                ...shippingQuoteFields,
              },
            };
        // If storage is unavailable, do not start a purchase we cannot recover.
        saved = persistCheckoutAttempt(window.sessionStorage, attemptKey, candidate);
        setAttempt(saved);
      }
      await resumeAttempt(saved);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Checkout could not be completed. Resume your saved checkout to try again.";
      toast.error(message);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleChangeCheckout = async () => {
    if (!attempt || !attemptKey || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await abandonCheckout.mutateAsync({ requestId: attempt.input.requestId });
      // The server tombstone commits before local state is removed. A delayed
      // request using the old ID now fails rather than creating a hidden order.
      window.sessionStorage.removeItem(attemptKey);
      setAttempt(null);
      setOrderId(null);
      setClientSecret(null);
      setAuthoritativeTax(null);
      setSelectedQuote(null);
      setCurrentStep("address");
      toast.success("Checkout reset. Confirm your details and select shipping again.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We could not safely reset this checkout. Resume it to check its status.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (needsAuthRedirect) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 min-h-[400px] px-4 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Redirecting to sign in...
        </p>
      </div>
    );
  }

  // Render recovery before live catalog guards: a full-lot reservation can make
  // the original listing unavailable, and an accepted offer may now be linked.
  if (recoveryError || (attempt && !clientSecret)) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-12 space-y-5">
        <h1 className="text-2xl font-bold">Resume checkout</h1>
        <p>{recoveryError ?? "Your checkout details are saved. Resume to recover the same order and payment. Your quantity and shipping details stay locked while we check its status."}</p>
        {!recoveryError && <Button disabled={isSubmitting} onClick={handleContinueToPayment}>
          {isSubmitting ? "Checking your order…" : "Resume saved checkout"}
        </Button>}
        {!recoveryError && <Button variant="outline" disabled={isSubmitting} onClick={handleChangeCheckout}>Change checkout details</Button>}
        <Button variant="outline" onClick={() => router.push("/buyer/orders")}>View my orders</Button>
      </div>
    );
  }

  // Fallback Step 3 view ONLY when a recovered full-lot reservation removed the listing from public catalog
  if (attempt && clientSecret && orderId && !listing) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-12 space-y-5">
        <h1 className="text-2xl font-bold">Complete payment</h1>
        {authoritativeTax && (
          <div className="rounded-lg border bg-muted/30 p-4 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sales tax</span>
              <span className="font-medium tabular-nums">{formatCurrency(authoritativeTax.amount)}</span>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <span>Order total</span>
              <span className="text-primary tabular-nums">{formatCurrency(authoritativeTax.total)}</span>
            </div>
          </div>
        )}
        <StripeProvider clientSecret={clientSecret}>
          <StripePaymentForm listingId={resolvedListingId} orderId={orderId} />
        </StripeProvider>
        <Button variant="outline" onClick={() => router.push(`/buyer/orders/${orderId}`)}>View this order</Button>
      </div>
    );
  }

  if (
    !attemptReady ||
    isLoading ||
    isPurchaseConfigLoading ||
    (offerId && isOfferLoading)
  ) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Listing Not Found</h1>
      </div>
    );
  }

  if (isPurchaseConfigError || !purchaseConfig) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Purchase rules unavailable</h1>
        <p className="mt-3 text-muted-foreground">
          We could not safely verify this listing&apos;s quantity and territory
          rules. No order has been created. Please return to the listing and
          try again.
        </p>
        <Button className="mt-6" onClick={() => router.back()}>
          Back to listing
        </Button>
      </div>
    );
  }

  // Use offer price if checking out from an accepted offer, otherwise listing price
  const pricePerSqFt = isOfferCheckout && offerPrice !== null
    ? offerPrice
    : (directPurchasePricing?.finalUnitPrice ??
        listing.buyNowPrice ??
        listing.askPricePerSqFt);
  const subtotal = Math.round(quantitySqFt * pricePerSqFt * 100) / 100;
  const buyerShippingCost = selectedQuote?.buyerFreightCharge ?? 0;
  const sellerFreightContribution =
    selectedQuote?.sellerFreightContribution ?? 0;
  const feeBreakdown = calculateOrderFees(
    subtotal,
    buyerShippingCost,
    sellerFreightContribution,
  );
  const buyerFee = feeBreakdown.buyerFee;
  const total = feeBreakdown.totalCharge;
  const displayedTotal = authoritativeTax?.total ?? total;

  const stepIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          if (currentStep === "shipping") {
            setSelectedQuote(null);
            setCurrentStep("address");
          } else {
            router.back();
          }
        }}
        className="mb-6"
      >
        <ArrowLeft className="mr-1 h-4 w-4" />
        {currentStep === "shipping" ? "Back to address" : "Back to listing"}
      </Button>

      <h1 className="text-2xl font-bold mb-4">Checkout</h1>

      {/* Accepted Offer banner */}
      {isOfferCheckout && (
        <div className="rounded-lg border-2 border-green-500 bg-green-50 p-4 mb-6 dark:bg-green-950/30">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" aria-hidden="true" />
            <p className="font-semibold text-green-800 dark:text-green-300">
              Completing checkout for accepted offer
            </p>
            <Badge variant="secondary" className="ml-auto bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">
              Accepted Offer
            </Badge>
          </div>
          {offer?.expiresAt && (
            <p className="text-sm text-green-700 dark:text-green-400 mt-1 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Payment due by{" "}
              {new Date(offer.expiresAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZoneName: "short",
              })}
            </p>
          )}
          <div className="mt-2 text-sm text-green-700 dark:text-green-400">
            Price: {formatCurrency(pricePerSqFt)}/sq ft | Quantity: {formatSqFt(quantitySqFt)} | Total: {formatCurrency(subtotal)}
          </div>
        </div>
      )}

      {/* Progress indicator */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((step, i) => (
          <div key={step.key} className="flex items-center gap-2">
            <div
              className={`flex items-center justify-center h-8 w-8 rounded-full text-sm font-medium ${
                i < stepIndex
                  ? "bg-primary text-primary-foreground"
                  : i === stepIndex
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {i < stepIndex ? (
                <Check className="h-4 w-4" />
              ) : (
                i + 1
              )}
            </div>
            <span
              className={`text-sm ${
                i <= stepIndex ? "font-medium" : "text-muted-foreground"
              }`}
            >
              {step.label}
            </span>
            {i < STEPS.length - 1 && (
              <div
                className={`h-px w-8 ${
                  i < stepIndex ? "bg-primary" : "bg-muted"
                }`}
              />
            )}
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-5 gap-8">
        {/* Left - Steps */}
        <div className="md:col-span-3 space-y-6">
          {/* Step 1: Address & Quantity */}
          {currentStep === "address" && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Order Quantity</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="quantitySqFt">Quantity (sq ft)</Label>
                    {(() => {
                      const moqUnit = listing.moqUnit;
                      const moqSqFt = moqUnit === "pallets" && listing.moq
                        ? listing.moq * (listing.sqFtPerBox ?? 20) * (listing.boxesPerPallet ?? 30)
                        : (listing.moq ?? 1);
                      const moqDisplay = moqUnit === "pallets" && listing.moq
                        ? `${listing.moq} pallet${listing.moq !== 1 ? "s" : ""} (~${formatSqFt(moqSqFt)})`
                        : listing.moq ? formatSqFt(listing.moq) : null;
                      const boxSize = listing.sqFtPerBox;
                      const boxCount = boxSize && quantitySqFt > 0
                        ? Math.round(quantitySqFt / boxSize)
                        : null;
                      const quantityField = register("quantitySqFt", {
                        valueAsNumber: true,
                      });
                      return (
                        <>
                          <Input
                            id="quantitySqFt"
                            type="number"
                            step={boxSize || "0.01"}
                            min={moqSqFt}
                            max={listing.totalSqFt}
                            defaultValue={isOfferCheckout && offerQuantity ? offerQuantity : listing.totalSqFt}
                            disabled={isOfferCheckout}
                            readOnly={!isOfferCheckout && purchaseConfig.fullLotOnly}
                            {...quantityField}
                            onBlur={(e) => {
                              quantityField.onBlur(e);
                              if (isOfferCheckout || purchaseConfig.fullLotOnly) return;
                              if (boxSize && boxSize > 0) {
                                const raw = parseFloat(e.target.value);
                                if (!isNaN(raw) && raw > 0) {
                                  const snapped = Math.ceil(raw / boxSize) * boxSize;
                                  const clamped = Math.min(
                                    Math.max(snapped, moqSqFt),
                                    listing.totalSqFt
                                  );
                                  setValue("quantitySqFt", clamped, {
                                    shouldValidate: true,
                                  });
                                }
                              }
                            }}
                            aria-describedby={
                              errors.quantitySqFt
                                ? "quantitySqFt-error"
                                : isOfferCheckout
                                  ? "quantitySqFt-locked"
                                  : purchaseConfig.fullLotOnly
                                    ? "quantitySqFt-full-lot"
                                    : undefined
                            }
                            aria-invalid={!!errors.quantitySqFt}
                          />
                          {errors.quantitySqFt && (
                            <p id="quantitySqFt-error" className="text-sm text-destructive">
                              {errors.quantitySqFt.message}
                            </p>
                          )}
                          {isOfferCheckout ? (
                            <p id="quantitySqFt-locked" className="text-xs text-muted-foreground">
                              Quantity is locked to accepted offer amount: {formatSqFt(offerQuantity ?? 0)}
                            </p>
                          ) : purchaseConfig.fullLotOnly ? (
                            <p id="quantitySqFt-full-lot" className="text-xs text-muted-foreground">
                              This listing is sold as one full lot. Quantity is
                              fixed at {formatSqFt(listing.totalSqFt)}.
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              Available: {formatSqFt(listing.totalSqFt)}
                              {moqDisplay && ` | Min order: ${moqDisplay}`}
                              {boxSize && boxCount !== null && (
                                <> | Sold in boxes of {boxSize} sq ft. {boxCount} box{boxCount !== 1 ? "es" : ""} ({formatSqFt(quantitySqFt)})</>
                              )}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Shipping Address</CardTitle>
                  <CardDescription>
                    Where should this order be delivered?
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {savedAddresses && savedAddresses.length > 0 && (
                    <div className="space-y-2">
                      <Label htmlFor="savedAddress">Saved Addresses</Label>
                      <select
                        id="savedAddress"
                        value={selectedAddressId}
                        onChange={(e) => handleAddressSelect(e.target.value as SavedAddressOption)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {savedAddresses.map((addr) => (
                          <option key={addr.id} value={addr.id}>
                            {addr.label} — {addr.name}, {addr.city}, {addr.state} {addr.zip}
                          </option>
                        ))}
                        <option value="new">Enter new address</option>
                      </select>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="shippingName">Full Name / Business</Label>
                    <Input
                      id="shippingName"
                      placeholder="Acme Flooring Co."
                      {...register("shippingName")}
                      aria-describedby={errors.shippingName ? "shippingName-error" : undefined}
                      aria-invalid={!!errors.shippingName}
                    />
                    {errors.shippingName && (
                      <p id="shippingName-error" className="text-sm text-destructive">
                        {errors.shippingName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="shippingAddress">Street Address</Label>
                    <Input
                      id="shippingAddress"
                      placeholder="123 Main St, Suite 100"
                      {...register("shippingAddress")}
                      aria-describedby={errors.shippingAddress ? "shippingAddress-error" : undefined}
                      aria-invalid={!!errors.shippingAddress}
                    />
                    {errors.shippingAddress && (
                      <p id="shippingAddress-error" className="text-sm text-destructive">
                        {errors.shippingAddress.message}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="shippingCity">City</Label>
                      <Input
                        id="shippingCity"
                        placeholder="Dallas"
                        {...register("shippingCity")}
                        aria-describedby={errors.shippingCity ? "shippingCity-error" : undefined}
                        aria-invalid={!!errors.shippingCity}
                      />
                      {errors.shippingCity && (
                        <p id="shippingCity-error" className="text-sm text-destructive">
                          {errors.shippingCity.message}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shippingState">State</Label>
                      <Input
                        id="shippingState"
                        placeholder="TX"
                        maxLength={2}
                        {...register("shippingState")}
                        aria-describedby={errors.shippingState ? "shippingState-error" : undefined}
                        aria-invalid={!!errors.shippingState}
                      />
                      {errors.shippingState && (
                        <p id="shippingState-error" className="text-sm text-destructive">
                          {errors.shippingState.message}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="shippingZip">ZIP</Label>
                      <Input
                        id="shippingZip"
                        placeholder="75001"
                        {...register("shippingZip")}
                        aria-describedby={errors.shippingZip ? "shippingZip-error" : undefined}
                        aria-invalid={!!errors.shippingZip}
                      />
                      {errors.shippingZip && (
                        <p id="shippingZip-error" className="text-sm text-destructive">
                          {errors.shippingZip.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="shippingPhone">Phone (optional)</Label>
                    <Input
                      id="shippingPhone"
                      type="tel"
                      placeholder="(555) 123-4567"
                      {...register("shippingPhone")}
                    />
                  </div>
                </CardContent>
              </Card>

              <Button
                type="button"
                className="w-full"
                size="lg"
                onClick={handleContinueToShipping}
              >
                <Truck className="mr-2 h-4 w-4" />
                Continue to Shipping
              </Button>
            </>
          )}

          {/* Step 2: Shipping Quote Selection */}
          {currentStep === "shipping" && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Delivery requirements</CardTitle>
                  <CardDescription>
                    Include any delivery requirements so your freight quotes stay accurate.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
                    <div className="space-y-1">
                      <Label htmlFor="liftgate-delivery" className="text-sm font-medium">
                        Liftgate delivery
                      </Label>
                      <p
                        id="liftgate-delivery-description"
                        className="text-sm text-muted-foreground"
                      >
                        Add this when the delivery site needs a powered tail lift to unload.
                      </p>
                    </div>
                    <Switch
                      id="liftgate-delivery"
                      checked={liftgateDelivery}
                      onCheckedChange={(checked) =>
                        handleAccessorialToggle(setLiftgateDelivery, checked)
                      }
                      aria-describedby="liftgate-delivery-description"
                      aria-label="Liftgate delivery"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
                    <div className="space-y-1">
                      <Label
                        htmlFor="residential-delivery"
                        className="text-sm font-medium"
                      >
                        Residential delivery
                      </Label>
                      <p
                        id="residential-delivery-description"
                        className="text-sm text-muted-foreground"
                      >
                        Use this when freight is going to a home or other non-commercial address.
                      </p>
                    </div>
                    <Switch
                      id="residential-delivery"
                      checked={residentialDelivery}
                      onCheckedChange={(checked) =>
                        handleAccessorialToggle(
                          setResidentialDelivery,
                          checked,
                        )
                      }
                      aria-describedby="residential-delivery-description"
                      aria-label="Residential delivery"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
                    <div className="space-y-1">
                      <Label
                        htmlFor="appointment-delivery"
                        className="text-sm font-medium"
                      >
                        Delivery appointment required
                      </Label>
                      <p
                        id="appointment-delivery-description"
                        className="text-sm text-muted-foreground"
                      >
                        Add this when the receiving site requires a scheduled delivery window.
                      </p>
                    </div>
                    <Switch
                      id="appointment-delivery"
                      checked={appointmentDelivery}
                      onCheckedChange={(checked) =>
                        handleAccessorialToggle(
                          setAppointmentDelivery,
                          checked,
                        )
                      }
                      aria-describedby="appointment-delivery-description"
                      aria-label="Delivery appointment required"
                    />
                  </div>
                </CardContent>
              </Card>

              <ShippingQuoteSelector
                listingId={resolvedListingId}
                destinationZip={shippingZip}
                quantitySqFt={quantitySqFt}
                liftgateDelivery={liftgateDelivery}
                residentialDelivery={residentialDelivery}
                appointmentDelivery={appointmentDelivery}
                selectedQuote={selectedQuote}
                onSelectQuote={setSelectedQuote}
                onClearQuote={() => setSelectedQuote(null)}
              />

              <Button
                type="button"
                className="w-full"
                size="lg"
                disabled={!selectedQuote || isSubmitting || createOrderFromOffer.isPending}
                onClick={handleContinueToPayment}
              >
                {isSubmitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="mr-2 h-4 w-4" />
                )}
                Continue to Payment
              </Button>
            </>
          )}

          {/* Step 3: Payment */}
          {currentStep === "payment" && clientSecret && orderId && (
            <div className="space-y-4">
              <StripeProvider clientSecret={clientSecret}>
                <StripePaymentForm
                  listingId={resolvedListingId}
                  orderId={orderId}
                />
              </StripeProvider>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push(`/buyer/orders/${orderId}`)}
              >
                View this order
              </Button>
            </div>
          )}
        </div>

        {/* Right - Order Summary */}
        <div className="md:col-span-2">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="text-lg">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Product */}
              <div className="flex gap-3">
                <div className="h-16 w-16 rounded-md bg-muted flex items-center justify-center overflow-hidden shrink-0 relative">
                  {listing.media?.[0] ? (
                    <Image
                      src={listing.media[0].url}
                      alt={listing.title}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : (
                    <Package className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium line-clamp-2">
                    {listing.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {listing.seller?.displayName ?? "Seller information unavailable"}
                  </p>
                </div>
              </div>

              {isOfferCheckout && (
                <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">
                  Accepted Offer Price
                </Badge>
              )}

              <Separator />

              {/* Pricing breakdown */}
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {formatSqFt(quantitySqFt)} x{" "}
                    {formatCurrency(pricePerSqFt)}/sq ft
                  </span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {directPurchasePricing?.partialQuantity.applied && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Full-lot unit price
                      </span>
                      <span>
                        {formatCurrency(
                          directPurchasePricing.currentBaseUnitPrice ?? 0,
                        )}/sq ft
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-muted-foreground">
                        Partial-order adjustment
                      </span>
                      <span className="text-right">
                        +{directPurchasePricing.partialQuantity.markupPercent}%
                        {" · "}
                        {formatCurrency(pricePerSqFt)}/sq ft
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Buyer fee ({BUYER_MARKETPLACE_FEE_PERCENT}% on inventory only)
                  </span>
                  <span>{formatCurrency(buyerFee)}</span>
                </div>
                {authoritativeTax ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Sales tax
                    </span>
                    <span>{formatCurrency(authoritativeTax.amount)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Sales tax</span>
                    <span className="text-right text-muted-foreground">
                      Calculated before payment
                    </span>
                  </div>
                )}
                {selectedQuote &&
                  (selectedQuote.sellerFreightContribution > 0 ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Full freight charge
                        </span>
                        <span>{formatCurrency(selectedQuote.shippingPrice)}</span>
                      </div>
                      <div className="flex justify-between gap-4 text-green-700 dark:text-green-400">
                        <span>Seller shipping credit</span>
                        <span>
                          -
                          {formatCurrency(
                            selectedQuote.sellerFreightContribution,
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between font-medium">
                        <span>
                          Buyer shipping ({selectedQuote.carrierName})
                        </span>
                        <span>
                          {formatCurrency(selectedQuote.buyerFreightCharge)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Buyer shipping ({selectedQuote.carrierName})
                      </span>
                      <span>
                        {formatCurrency(selectedQuote.buyerFreightCharge)}
                      </span>
                    </div>
                  ))}
                <Separator />
                <div className="flex justify-between font-semibold text-base">
                  <span>{authoritativeTax ? "Total" : "Total (before tax)"}</span>
                  <span className="text-primary">
                    {formatCurrency(displayedTotal)}
                  </span>
                </div>
              </div>

              {authoritativeTax?.status === "calculated" && (
                <p className="text-xs text-muted-foreground">
                  Tax was calculated from the delivery address and the
                  listing&apos;s verified product category. The amount above is
                  included in the PaymentIntent total.
                </p>
              )}
              {authoritativeTax?.status === "disabled" && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Tax calculation is disabled in this non-production
                  environment. Production checkout cannot run in this mode.
                </p>
              )}

              {selectedQuote && (
                <p className="text-xs text-muted-foreground">
                  Est. delivery: {selectedQuote.transitDays} business days via {selectedQuote.carrierName}
                </p>
              )}

              {purchaseConfig?.sellingTerritoryMode === "allowed_states" &&
                purchaseConfig.allowedDestinationStates.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Seller territory: {purchaseConfig.allowedDestinationStates.join(", ")}
                  </p>
                )}

              <p className="text-xs text-center text-muted-foreground">
                By placing this order, you agree to our{" "}
                <Link
                  href="/terms"
                  className="underline underline-offset-2 hover:text-foreground"
                >
                  Terms of Service
                </Link>
                . Seller fees are handled separately from the buyer checkout
                total.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <CheckoutPageContent />
    </Suspense>
  );
}

