"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Calculator, Truck } from "lucide-react";
import {
  calculateBuyerFee,
  formatCurrency,
  formatPricePerSqFt,
  formatSqFt,
} from "@/lib/utils";
import { BUYER_MARKETPLACE_FEE_PERCENT } from "@/lib/fees";
import { resolveListingUnitPrice } from "@/lib/listing-pricing";

interface FreightEstimateProps {
  originZip?: string;
  originRegion?: string | null;
  weightLbs?: number;
  unitPrice?: number;
  totalSqFt?: number;
  sqFtPerBox?: number | null;
  boxesPerPallet?: number | null;
  totalPallets?: number | null;
  palletWeight?: number | null;
  moq?: number | null;
  moqUnit?: "pallets" | "sqft" | null;
  fullLotOnly?: boolean;
  partialQuantityMarkupPercent?: number | null;
  freightReady?: boolean;
}

export function FreightEstimate({
  originZip,
  originRegion,
  weightLbs = 1000,
  unitPrice,
  totalSqFt,
  sqFtPerBox,
  boxesPerPallet,
  totalPallets,
  palletWeight,
  moq,
  moqUnit,
  fullLotOnly = false,
  partialQuantityMarkupPercent = null,
  freightReady = true,
}: FreightEstimateProps) {
  const [destinationZip, setDestinationZip] = useState("");
  const [preparedDestinationZip, setPreparedDestinationZip] = useState<
    string | null
  >(null);
  const [requestedSqFtInput, setRequestedSqFtInput] = useState<string>(() =>
    totalSqFt != null ? String(totalSqFt) : "",
  );

  const normalizedDestinationZip = destinationZip.trim();
  const hasValidDestinationZip = /^\d{5}(?:-\d{4})?$/.test(
    normalizedDestinationZip,
  );

  const hasLotCalculator =
    unitPrice != null &&
    unitPrice > 0 &&
    totalSqFt != null &&
    totalSqFt > 0;

  const effectiveMoqSqFt =
    moq != null && moq > 0
      ? moqUnit === "pallets"
        ? moq * (sqFtPerBox ?? 20) * (boxesPerPallet ?? 30)
        : moq
      : 0;

  const parsedRequestedSqFt = Number.parseFloat(requestedSqFtInput);
  const rawQuantity = fullLotOnly
    ? (totalSqFt ?? 0)
    : Number.isFinite(parsedRequestedSqFt) && parsedRequestedSqFt > 0
      ? Math.min(parsedRequestedSqFt, totalSqFt ?? parsedRequestedSqFt)
      : (totalSqFt ?? 0);

  const snappedBoxCount =
    sqFtPerBox && sqFtPerBox > 0 && rawQuantity > 0
      ? Math.ceil(rawQuantity / sqFtPerBox)
      : null;

  const effectiveQuantity =
    fullLotOnly || !sqFtPerBox || sqFtPerBox <= 0 || snappedBoxCount == null
      ? rawQuantity
      : Math.min(snappedBoxCount * sqFtPerBox, totalSqFt ?? rawQuantity);

  const estimatedPallets =
    boxesPerPallet && boxesPerPallet > 0 && snappedBoxCount != null
      ? Math.max(1, Math.ceil(snappedBoxCount / boxesPerPallet))
      : totalPallets && totalPallets > 0 && totalSqFt && totalSqFt > 0
        ? Math.max(1, Math.ceil((effectiveQuantity / totalSqFt) * totalPallets))
        : null;

  const computedWeightLbs =
    palletWeight && palletWeight > 0 && estimatedPallets
      ? Math.round(palletWeight * estimatedPallets)
      : weightLbs;

  const pricingSnapshot = hasLotCalculator
    ? resolveListingUnitPrice({
        baseUnitPrice: unitPrice,
        availableQuantity: totalSqFt,
        requestedQuantity: effectiveQuantity,
        fullLotOnly,
        partialQuantityMarkupPercent,
      })
    : null;

  const effectiveUnitPrice = pricingSnapshot?.finalUnitPrice ?? unitPrice ?? 0;
  const estimatedSubtotal =
    Math.round(effectiveQuantity * effectiveUnitPrice * 100) / 100;
  const estimatedBuyerFee = calculateBuyerFee(estimatedSubtotal);
  const estimatedPreFreightTotal = estimatedSubtotal + estimatedBuyerFee;
  const isBelowMoq =
    !fullLotOnly &&
    effectiveMoqSqFt > 0 &&
    effectiveQuantity < effectiveMoqSqFt - 0.01;

  const handleApplyOverage = () => {
    if (!totalSqFt || fullLotOnly) return;
    const base =
      Number.isFinite(parsedRequestedSqFt) && parsedRequestedSqFt > 0
        ? parsedRequestedSqFt
        : totalSqFt;
    const withOverage = Math.min(totalSqFt, Math.ceil(base * 1.1));
    setRequestedSqFtInput(String(withOverage));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidDestinationZip) {
      return;
    }

    setPreparedDestinationZip(normalizedDestinationZip);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          {hasLotCalculator ? (
            <>
              <Calculator className="h-5 w-5" aria-hidden="true" />
              Quantity &amp; Freight Estimator
            </>
          ) : (
            <>
              <Truck className="h-5 w-5" aria-hidden="true" />
              Freight Quote
            </>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasLotCalculator && (
          <>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="estimator-sqft" className="text-sm">
                    Project Quantity (sq ft)
                  </Label>
                  {!fullLotOnly && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={handleApplyOverage}
                      >
                        +10% overage
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() => setRequestedSqFtInput(String(totalSqFt))}
                      >
                        Full lot
                      </Button>
                    </div>
                  )}
                </div>
                <Input
                  id="estimator-sqft"
                  type="number"
                  min={effectiveMoqSqFt > 0 ? effectiveMoqSqFt : 1}
                  max={totalSqFt}
                  step={sqFtPerBox && sqFtPerBox > 0 ? sqFtPerBox : 1}
                  value={fullLotOnly ? String(totalSqFt) : requestedSqFtInput}
                  onChange={(e) => setRequestedSqFtInput(e.target.value)}
                  readOnly={fullLotOnly}
                  className={fullLotOnly ? "bg-muted tabular-nums" : "tabular-nums"}
                />
                {fullLotOnly ? (
                  <p className="text-xs text-muted-foreground">
                    Sold as one full lot ({formatSqFt(totalSqFt)}).
                  </p>
                ) : isBelowMoq ? (
                  <p className="text-xs text-destructive" role="alert">
                    Below minimum order of {formatSqFt(effectiveMoqSqFt)}.
                  </p>
                ) : null}
              </div>

              <dl className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-xs tabular-nums">
                {snappedBoxCount != null && sqFtPerBox && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Boxes required</dt>
                    <dd className="font-medium">
                      {snappedBoxCount.toLocaleString()} box
                      {snappedBoxCount === 1 ? "" : "es"} ({formatSqFt(effectiveQuantity)})
                    </dd>
                  </div>
                )}
                {estimatedPallets != null && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Est. pallets</dt>
                    <dd className="font-medium">
                      {estimatedPallets.toLocaleString()} pallet
                      {estimatedPallets === 1 ? "" : "s"}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Effective unit price</dt>
                  <dd className="font-medium">
                    {formatPricePerSqFt(effectiveUnitPrice)}
                    {pricingSnapshot?.partialQuantity.applied && (
                      <span className="ml-1 text-amber-700 dark:text-amber-400">
                        (+{pricingSnapshot.partialQuantity.markupPercent}% partial)
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Inventory subtotal</dt>
                  <dd className="font-medium">{formatCurrency(estimatedSubtotal)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Buyer fee ({BUYER_MARKETPLACE_FEE_PERCENT}%)
                  </dt>
                  <dd className="font-medium">{formatCurrency(estimatedBuyerFee)}</dd>
                </div>
                <Separator className="my-1" />
                <div className="flex justify-between gap-2 text-sm font-semibold">
                  <dt>Est. before freight &amp; tax</dt>
                  <dd className="text-primary">
                    {formatCurrency(estimatedPreFreightTotal)}
                  </dd>
                </div>
              </dl>
            </div>
            <Separator />
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {originZip ? (
            <div className="space-y-1.5">
              <Label htmlFor="origin-zip" className="text-sm">
                Origin ZIP Code
              </Label>
              <Input
                id="origin-zip"
                value={originZip}
                disabled
                className="bg-muted"
              />
            </div>
          ) : originRegion ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Origin Region</span>
              <span className="font-medium text-foreground">{originRegion}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="destination-zip" className="text-sm">
              Destination ZIP Code
            </Label>
            <Input
              id="destination-zip"
              type="text"
              placeholder="Enter your ZIP code"
              value={destinationZip}
              onChange={(e) => setDestinationZip(e.target.value)}
              maxLength={10}
              pattern="[0-9]{5}(-[0-9]{4})?"
            />
          </div>

          <Button
            type="submit"
            variant={hasLotCalculator ? "outline" : "default"}
            className="w-full"
            disabled={!hasValidDestinationZip}
          >
            Review quote steps
          </Button>
        </form>

        {preparedDestinationZip && (
          <div className="space-y-2 rounded-lg border bg-muted/50 p-4">
            <div className="text-sm font-medium">
              {freightReady
                ? "Exact freight quote available at checkout"
                : "Seller freight setup required before quoting"}
            </div>
            <p className="text-sm text-muted-foreground">
              {freightReady
                ? `Use ZIP ${preparedDestinationZip} during authenticated checkout to request live Priority1 carrier quotes before payment.`
                : `Contact the seller with destination ZIP ${preparedDestinationZip} to confirm freight availability while they complete shipping setup.`}
            </p>
            <p className="text-xs text-muted-foreground">
              Carrier pricing depends on pallet count, shipment weight,
              dimensions, accessorials, and delivery timing. This page does not
              invent a freight rate.
            </p>
          </div>
        )}

        {computedWeightLbs > 0 && (
          <p className="text-xs text-muted-foreground">
            Carrier quotes also use the seller&apos;s pallet data and the
            approximate shipment weight of {computedWeightLbs.toLocaleString()} lbs.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

