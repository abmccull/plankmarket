"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorState } from "@/components/ui/state-panel";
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
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/utils";
import {
  DollarSign,
  CreditCard,
  Globe,
  Shield,
  Clock,
  Server,
  FileText,
  Loader2,
  Save,
  RotateCcw,
  ReceiptText,
  AlertTriangle,
} from "lucide-react";
import {
  basisPointsToPercent,
  CURRENT_COMMERCIAL_POLICY,
} from "@/lib/commercial-policy";

type EditableSettingKey =
  | "listingExpiryDays"
  | "maxPhotosPerListing"
  | "platformName"
  | "supportEmail"
  | "escrowReleaseDays";

interface SettingsDraftValues {
  buyerFeePercent: string;
  sellerFeePercent: string;
  listingExpiryDays: string;
  maxPhotosPerListing: string;
  platformName: string;
  supportEmail: string;
  escrowReleaseDays: string;
}

const EDITABLE_KEYS: EditableSettingKey[] = [
  "escrowReleaseDays",
  "platformName",
  "supportEmail",
  "maxPhotosPerListing",
  "listingExpiryDays",
];

function deriveDraftFromSettings(
  settings: Record<string, unknown> | undefined,
): SettingsDraftValues {
  return {
    buyerFeePercent: String((settings?.buyerFeePercent as number) ?? 5),
    sellerFeePercent: String((settings?.sellerFeePercent as number) ?? 5),
    listingExpiryDays: String((settings?.listingExpiryDays as number) ?? 90),
    maxPhotosPerListing: String((settings?.maxPhotosPerListing as number) ?? 20),
    platformName: String((settings?.platformName as string) ?? "PlankMarket"),
    supportEmail: String(
      (settings?.supportEmail as string) ?? "support@plankmarket.com",
    ),
    escrowReleaseDays: String((settings?.escrowReleaseDays as number) ?? 3),
  };
}

function parseStrictInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export default function AdminSettingsPage() {
  const settingsQuery = trpc.admin.getSettings.useQuery();
  const taxReadinessQuery = trpc.admin.getTaxReadiness.useQuery();
  const utils = trpc.useUtils();

  // Store only the admin's dirty overrides merged on top of live server settings.
  // This prevents stale initial defaults from ever overwriting unrelated saved fields.
  const [draftPatch, setDraftPatch] = useState<
    Partial<Record<EditableSettingKey, string>>
  >({});
  const [validationErrors, setValidationErrors] = useState<
    Partial<Record<EditableSettingKey, string>>
  >({});
  const [pendingUpdates, setPendingUpdates] = useState<
    Array<{ key: EditableSettingKey; value: string | number }> | null
  >(null);

  const serverValues = deriveDraftFromSettings(settingsQuery.data);
  const form: SettingsDraftValues = {
    ...serverValues,
    ...draftPatch,
  };

  const dirtyKeys = EDITABLE_KEYS.filter(
    (key) => draftPatch[key] !== undefined && draftPatch[key] !== serverValues[key],
  );
  const isDirty = dirtyKeys.length > 0;

  const updateMutation = trpc.admin.updateSettings.useMutation({
    onSuccess: () => {
      toast.success("Settings saved successfully");
      setDraftPatch({});
      setValidationErrors({});
      setPendingUpdates(null);
      void utils.admin.getSettings.invalidate();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const handleChange = (key: EditableSettingKey, value: string) => {
    setDraftPatch((prev) => ({ ...prev, [key]: value }));
    setValidationErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleDiscard = () => {
    setDraftPatch({});
    setValidationErrors({});
  };

  const buildValidatedUpdates = (): Array<{
    key: EditableSettingKey;
    value: string | number;
  }> | null => {
    const errors: Partial<Record<EditableSettingKey, string>> = {};
    const updates: Array<{ key: EditableSettingKey; value: string | number }> = [];

    for (const key of dirtyKeys) {
      const raw = form[key];
      if (key === "escrowReleaseDays") {
        const num = parseStrictInt(raw);
        if (num === null || num < 1 || num > 30) {
          errors[key] = "Enter a whole number between 1 and 30 days.";
        } else {
          updates.push({ key, value: num });
        }
      } else if (key === "maxPhotosPerListing") {
        const num = parseStrictInt(raw);
        if (num === null || num < 1 || num > 50) {
          errors[key] = "Enter a whole number between 1 and 50 photos.";
        } else {
          updates.push({ key, value: num });
        }
      } else if (key === "listingExpiryDays") {
        const num = parseStrictInt(raw);
        if (num === null || num < 1 || num > 365) {
          errors[key] = "Enter a whole number between 1 and 365 days.";
        } else {
          updates.push({ key, value: num });
        }
      } else if (key === "platformName") {
        const trimmed = raw.trim();
        if (trimmed.length < 2 || trimmed.length > 60) {
          errors[key] = "Platform name must be 2–60 characters.";
        } else {
          updates.push({ key, value: trimmed });
        }
      } else if (key === "supportEmail") {
        const trimmed = raw.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          errors[key] = "Enter a valid support email address.";
        } else {
          updates.push({ key, value: trimmed });
        }
      }
    }

    setValidationErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.error("Please correct the highlighted setting values before saving.");
      return null;
    }

    return updates;
  };

  const handleSave = () => {
    const updates = buildValidatedUpdates();
    if (!updates || updates.length === 0) return;

    const changesEscrowDelay = updates.some(
      (update) => update.key === "escrowReleaseDays",
    );
    if (changesEscrowDelay) {
      setPendingUpdates(updates);
      return;
    }

    updateMutation.mutate(updates);
  };

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-6 w-72" />
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-40" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Platform Settings</h1>
          <p className="text-muted-foreground mt-1">
            Platform configuration and fee structure
          </p>
        </div>
        <QueryErrorState
          title="Platform settings unavailable"
          description="We could not load current settings from the server. Retry before making edits so saved values are never overwritten."
          onRetry={() => void settingsQuery.refetch()}
          isRetrying={settingsQuery.isFetching}
        />
      </div>
    );
  }

  const taxReadiness = taxReadinessQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Platform Settings</h1>
          <p className="text-muted-foreground mt-1">
            Platform configuration and fee structure
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDiscard}
              disabled={updateMutation.isPending}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Discard
            </Button>
          )}
          <Button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
          >
            {updateMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save Changes
          </Button>
        </div>
      </div>

      {/* Fee Structure */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            <CardTitle>Fee Structure</CardTitle>
            <Badge variant="outline" className="ml-auto">
              Code-defined policy
            </Badge>
          </div>
          <CardDescription>
            Version {CURRENT_COMMERCIAL_POLICY.version} is immutable for every
            order that uses it. A pricing change requires a new policy version.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label htmlFor="buyerFeePercent">Buyer Fee (%)</Label>
              <Input
                id="buyerFeePercent"
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={form.buyerFeePercent}
                disabled
                readOnly
              />
              <p className="text-xs text-muted-foreground">
                Fixed at{" "}
                {basisPointsToPercent(
                  CURRENT_COMMERCIAL_POLICY.buyerMarketplaceFeeBps,
                )}
                % of inventory subtotal only
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sellerFeePercent">Seller Fee (%)</Label>
              <Input
                id="sellerFeePercent"
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={form.sellerFeePercent}
                disabled
                readOnly
              />
              <p className="text-xs text-muted-foreground">
                Fixed at{" "}
                {basisPointsToPercent(
                  CURRENT_COMMERCIAL_POLICY.sellerMarketplaceFeeBps,
                )}
                % of inventory subtotal
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Stripe Processing</p>
              <p className="text-2xl font-bold">2.9% + $0.30</p>
              <p className="text-xs text-muted-foreground mt-1">
                Seller share applies to inventory subtotal only. Platform absorbs shipping-related processor cost.
              </p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">Freight markup</p>
              <p className="text-2xl font-bold">
                {basisPointsToPercent(
                  CURRENT_COMMERCIAL_POLICY.shippingMarkupBps,
                )}
                %
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Applied to the carrier rate and snapshotted with the order.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sales-tax readiness */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-primary" />
            <CardTitle>Sales-tax readiness</CardTitle>
            <Badge variant="outline" className="ml-auto">
              Deployment config
            </Badge>
          </div>
          <CardDescription>
            Configuration visibility only. The liability decision and approved
            tax codes are controlled deployment and review evidence, not
            editable fee settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {taxReadinessQuery.isError ? (
            <QueryErrorState
              title="Sales-tax readiness unavailable"
              description="Could not load current Stripe Tax configuration status."
              onRetry={() => void taxReadinessQuery.refetch()}
              isRetrying={taxReadinessQuery.isFetching}
            />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-muted-foreground">Liability mode</p>
                  <p className="mt-1 font-medium">
                    {taxReadiness?.policy.mode ?? "Unavailable"}
                  </p>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-muted-foreground">Policy version</p>
                  <p className="mt-1 font-medium">
                    {taxReadiness?.policy.version ?? "—"}
                  </p>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-muted-foreground">
                    Legal decision acknowledged
                  </p>
                  <Badge
                    className="mt-1"
                    variant={
                      taxReadiness?.policy.legalDecisionAcknowledged
                        ? "success"
                        : "destructive"
                    }
                  >
                    {taxReadiness?.policy.legalDecisionAcknowledged
                      ? "Acknowledged"
                      : "Not acknowledged"}
                  </Badge>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-muted-foreground">
                    Active listing tax codes
                  </p>
                  <p className="mt-1 font-medium">
                    {taxReadiness?.listings.verifiedTaxCode ?? 0} verified /{" "}
                    {taxReadiness?.listings.active ?? 0} active
                  </p>
                </div>
              </div>
              {taxReadiness?.configurationIssues &&
                taxReadiness.configurationIssues.length > 0 && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                    <div className="flex items-center gap-2 font-medium">
                      <AlertTriangle className="h-4 w-4" />
                      Production tax gates remain
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                      {taxReadiness.configurationIssues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                )}
              <p className="text-xs text-muted-foreground">
                Checkout verifies the listing code, buyer and ship-from addresses,
                and the active Stripe registration in the selected liability
                context. A zero-dollar tax result is accepted only as a persisted
                provider calculation with jurisdiction evidence.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Payment Configuration */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            <CardTitle>Payment Configuration</CardTitle>
            <Badge variant="success" className="ml-auto">
              Runtime effective
            </Badge>
          </div>
          <CardDescription>
            Stripe Connect payment hold and seller transfer release timing
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium">Payment Processor</p>
              <p className="text-xs text-muted-foreground">Primary payment gateway</p>
            </div>
            <Badge variant="success">Stripe Connect</Badge>
          </div>
          <Separator />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between py-2">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <Label htmlFor="escrowReleaseDays">
                  Payment release delay (days after carrier pickup)
                </Label>
                <Badge variant="success" className="text-[10px]">
                  Live runtime setting
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Live Stripe payment-hold delay before transferring funds to the
                seller&apos;s Connect account after verified carrier pickup (1–30 days).
              </p>
              {validationErrors.escrowReleaseDays && (
                <p className="text-xs text-destructive">
                  {validationErrors.escrowReleaseDays}
                </p>
              )}
            </div>
            <Input
              id="escrowReleaseDays"
              type="number"
              min="1"
              max="30"
              step="1"
              className="w-24"
              value={form.escrowReleaseDays}
              onChange={(e) => handleChange("escrowReleaseDays", e.target.value)}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium">Accepted Payment Methods</p>
              <p className="text-xs text-muted-foreground">Cards and bank transfers</p>
            </div>
            <span className="text-sm font-medium">Credit/Debit, ACH</span>
          </div>
        </CardContent>
      </Card>

      {/* Platform Info */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            <CardTitle>Platform Information</CardTitle>
            <Badge variant="secondary" className="ml-auto">
              Reference metadata
            </Badge>
          </div>
          <CardDescription>
            Stored operational metadata for administrative reference (does not
            override hardcoded brand/email deployment environment variables).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="platformName">Platform Name</Label>
              <Input
                id="platformName"
                value={form.platformName}
                onChange={(e) => handleChange("platformName", e.target.value)}
              />
              {validationErrors.platformName && (
                <p className="text-xs text-destructive">
                  {validationErrors.platformName}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="supportEmail">Support Email</Label>
              <Input
                id="supportEmail"
                type="email"
                value={form.supportEmail}
                onChange={(e) => handleChange("supportEmail", e.target.value)}
              />
              {validationErrors.supportEmail && (
                <p className="text-xs text-destructive">
                  {validationErrors.supportEmail}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Listing Settings */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Listing Configuration</CardTitle>
              <Badge variant="secondary" className="ml-auto text-[10px]">
                Reference metadata
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Stored reference targets; listing validators currently enforce
              schema-level limits.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1 py-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="maxPhotosPerListing" className="text-sm">
                  Max Photos per Listing
                </Label>
                <Input
                  id="maxPhotosPerListing"
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  className="w-24"
                  value={form.maxPhotosPerListing}
                  onChange={(e) =>
                    handleChange("maxPhotosPerListing", e.target.value)
                  }
                />
              </div>
              {validationErrors.maxPhotosPerListing && (
                <p className="text-xs text-destructive">
                  {validationErrors.maxPhotosPerListing}
                </p>
              )}
            </div>
            <Separator />
            <div className="space-y-1 py-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="listingExpiryDays" className="text-sm">
                  Listing Expiry (days)
                </Label>
                <Input
                  id="listingExpiryDays"
                  type="number"
                  min="1"
                  max="365"
                  step="1"
                  className="w-24"
                  value={form.listingExpiryDays}
                  onChange={(e) =>
                    handleChange("listingExpiryDays", e.target.value)
                  }
                />
              </div>
              {validationErrors.listingExpiryDays && (
                <p className="text-xs text-destructive">
                  {validationErrors.listingExpiryDays}
                </p>
              )}
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Material Categories</p>
              <span className="text-sm font-medium">6 types</span>
            </div>
          </CardContent>
        </Card>

        {/* Verification Settings */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Seller Verification</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Verification Required</p>
              <Badge variant="success">Yes</Badge>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Review Time SLA</p>
              <span className="text-sm font-medium">1-3 business days</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Required Documents</p>
              <span className="text-sm font-medium">Business license, EIN</span>
            </div>
          </CardContent>
        </Card>

        {/* Support Hours */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Support Hours</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Monday - Friday</p>
              <span className="text-sm font-medium">9:00 AM - 6:00 PM ET</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Response SLA</p>
              <span className="text-sm font-medium">24 hours</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Weekend Support</p>
              <Badge variant="outline">Closed</Badge>
            </div>
          </CardContent>
        </Card>

        {/* Platform Info */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Platform Info</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Coverage</p>
              <span className="text-sm font-medium">All 50 US States</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Governing Law</p>
              <span className="text-sm font-medium">State of Wyoming</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Legal Entity</p>
              <span className="text-sm font-medium">ABM Studios LLC (Wyoming)</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between py-1">
              <p className="text-sm">Marketplace Type</p>
              <Badge>
                <Globe className="h-3 w-3 mr-1" />
                B2B
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation dialog when modifying live payment release delay */}
      <AlertDialog
        open={Boolean(pendingUpdates)}
        onOpenChange={(open) => !open && setPendingUpdates(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Confirm payment release delay change
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are changing the live Stripe payment-hold delay from{" "}
              <strong>{serverValues.escrowReleaseDays} day(s)</strong> to{" "}
              <strong>{form.escrowReleaseDays} day(s)</strong> after verified
              carrier pickup. This immediately affects upcoming seller Connect
              payout schedules and is recorded in the audit log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={updateMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingUpdates) {
                  updateMutation.mutate(pendingUpdates);
                }
              }}
            >
              {updateMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm &amp; Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
