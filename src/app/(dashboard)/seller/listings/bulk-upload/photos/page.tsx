"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { useBulkUploadStore } from "@/lib/stores/bulk-upload-store";
import { BulkPhotoUpload } from "@/components/listings/bulk-photo-upload";
import { ProGate } from "@/components/pro-gate";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, getErrorMessage, cn } from "@/lib/utils";
import { celebrateMilestone } from "@/lib/utils/celebrate";
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";

export default function BulkPhotoWizardPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const utils = trpc.useUtils();
  const [hasPendingPhotos, setHasPendingPhotos] = useState(false);

  const {
    batchId,
    listings,
    currentPhotoIndex,
    hasHydrated,
    bindSeller,
    setCurrentPhotoIndex,
    reset,
  } = useBulkUploadStore();

  const requiresVerification =
    !!user &&
    user.role !== "admin" &&
    user.verificationStatus !== "verified";

  useEffect(() => {
    if (user?.id) {
      bindSeller(user.id);
    }
  }, [user?.id, bindSeller]);

  useEffect(() => {
    if (!requiresVerification) return;
    toast.error("Verification is required before publishing listings.");
    router.replace("/seller/verification");
  }, [requiresVerification, router]);

  const requireSavedPhotos = () => {
    if (!hasPendingPhotos) return true;
    toast.error("Please wait for your photo changes to finish saving.");
    return false;
  };

  const publishMutation = trpc.listing.publishBulk.useMutation({
    onSuccess: async (data) => {
      await Promise.all([
        utils.listing.getMyListings.invalidate(),
        utils.listing.getSellerStats.invalidate(),
        utils.auth.getOnboardingProgress.invalidate(),
      ]);
      celebrateMilestone(
        "Listings Published!",
        `${data.publishedCount} listing${data.publishedCount !== 1 ? "s" : ""} are now live${data.skippedCount > 0 ? `. ${data.skippedCount} skipped (no photos).` : "."}`
      );
      reset();
      router.push("/seller/listings");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to publish listings"));
    },
  });

  useEffect(() => {
    if (!hasHydrated || requiresVerification) return;
    if (!batchId || listings.length === 0) {
      router.replace("/seller/listings/bulk-upload");
    }
  }, [hasHydrated, requiresVerification, batchId, listings.length, router]);

  if (requiresVerification) {
    return null;
  }

  if (!hasHydrated) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!batchId || listings.length === 0) {
    return null;
  }

  const safeIndex = Math.min(currentPhotoIndex, listings.length - 1);
  const currentListing = listings[safeIndex];
  const listingsWithPhotos = listings.filter((l) => l.hasPhotos);
  const progressPercent = (listingsWithPhotos.length / listings.length) * 100;

  const handlePrevious = () => {
    if (!requireSavedPhotos()) return;
    if (safeIndex > 0) {
      setCurrentPhotoIndex(safeIndex - 1);
    }
  };

  const handleNext = () => {
    if (!requireSavedPhotos()) return;
    if (safeIndex < listings.length - 1) {
      setCurrentPhotoIndex(safeIndex + 1);
    }
  };

  const handlePublish = () => {
    if (!requireSavedPhotos()) return;
    const idsWithPhotos = listingsWithPhotos.map((l) => l.id);
    if (idsWithPhotos.length === 0) {
      toast.error("Add photos to at least one listing before publishing");
      return;
    }
    publishMutation.mutate({ listingIds: idsWithPhotos });
  };

  const handleSaveExit = async () => {
    if (!requireSavedPhotos()) return;
    await Promise.all([
      utils.listing.getMyListings.invalidate(),
      utils.listing.getSellerStats.invalidate(),
    ]);
    toast.info(
      `${listings.length} listing${listings.length !== 1 ? "s" : ""} saved as drafts. Add photos anytime from your listings page.`
    );
    reset();
    router.push("/seller/listings");
  };

  return (
    <ProGate feature="Bulk CSV Import">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Add Photos</h1>
          <p className="mt-1 text-muted-foreground">
            Add photos to your draft listings before publishing
          </p>
        </div>

        {/* Progress bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {listingsWithPhotos.length} of {listings.length} listings have photos
            </span>
            <span className="text-muted-foreground">
              {Math.round(progressPercent)}%
            </span>
          </div>
          <Progress value={progressPercent} className="h-2" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
          {/* Sidebar — listing list */}
          <div className="max-h-[600px] overflow-auto rounded-lg border">
            <div className="border-b bg-muted/30 p-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Listings ({listings.length})
              </p>
            </div>
            <div className="divide-y">
              {listings.map((listing, index) => (
                <button
                  key={listing.id}
                  type="button"
                  onClick={() => {
                    if (requireSavedPhotos()) setCurrentPhotoIndex(index);
                  }}
                  className={cn(
                    "w-full px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/50",
                    index === safeIndex && "border-l-2 border-l-primary bg-primary/5"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {listing.hasPhotos ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Camera className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span className="truncate font-medium">{listing.title}</span>
                  </div>
                  <div className="ml-6 mt-0.5 text-xs text-muted-foreground">
                    {listing.materialType} &middot; {listing.totalSqFt.toLocaleString()} sqft
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Main area */}
          <div className="space-y-4">
            {/* Current listing info */}
            <div className="rounded-lg border bg-muted/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{currentListing.title}</h2>
                  <p className="text-sm text-muted-foreground">
                    {currentListing.materialType} &middot;{" "}
                    {currentListing.totalSqFt.toLocaleString()} sqft &middot;{" "}
                    {formatCurrency(currentListing.askPricePerSqFt)}/sqft
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  Listing {safeIndex + 1} of {listings.length}
                </span>
              </div>
            </div>

            {/* Photo upload */}
            <BulkPhotoUpload
              key={currentListing.id}
              listingId={currentListing.id}
              onPendingChange={setHasPendingPhotos}
            />

            {/* Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={safeIndex === 0 || hasPendingPhotos}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleNext}
                  disabled={safeIndex === listings.length - 1 || hasPendingPhotos}
                >
                  Next
                  <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </Button>
                {!currentListing.hasPhotos && safeIndex < listings.length - 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleNext}
                    disabled={hasPendingPhotos}
                    className="text-muted-foreground"
                  >
                    Skip (No Photos Yet)
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSaveExit()}
                  disabled={hasPendingPhotos}
                >
                  <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
                  Save as Drafts &amp; Exit
                </Button>
                <Button
                  type="button"
                  onClick={handlePublish}
                  disabled={
                    listingsWithPhotos.length === 0 ||
                    publishMutation.isPending ||
                    hasPendingPhotos
                  }
                >
                  {publishMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    `Publish ${listingsWithPhotos.length > 0 ? listingsWithPhotos.length : ""} With Photos`
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ProGate>
  );
}
