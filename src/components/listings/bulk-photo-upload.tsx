"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { PhotoUpload } from "@/components/listings/photo-upload";
import { useBulkUploadStore } from "@/lib/stores/bulk-upload-store";
import { CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/utils";

interface BulkPhotoUploadProps {
  listingId: string;
  onPendingChange?: (pending: boolean) => void;
}

export function BulkPhotoUpload({ listingId, onPendingChange }: BulkPhotoUploadProps) {
  const [failedIds, setFailedIds] = useState<string[] | null>(null);
  const [lastSavedCount, setLastSavedCount] = useState<number | null>(null);
  const queuedIdsRef = useRef<string[] | null>(null);
  const utils = trpc.useUtils();
  const markListingHasPhotos = useBulkUploadStore((s) => s.markListingHasPhotos);

  const save = trpc.listing.update.useMutation({
    onSuccess: async (_data, variables) => {
      const savedCount = variables.data.mediaIds?.length ?? 0;
      setFailedIds(null);
      setLastSavedCount(savedCount);
      markListingHasPhotos(listingId, savedCount);
      await utils.upload.getListingMedia.invalidate({ listingId });

      // Flush latest queued change if another upload/reorder happened while saving
      if (queuedIdsRef.current !== null) {
        const nextIds = queuedIdsRef.current;
        queuedIdsRef.current = null;
        save.mutate({ id: listingId, data: { mediaIds: nextIds } });
      }
    },
    onError: (error, variables) => {
      const attemptedIds = variables.data.mediaIds ?? [];
      setFailedIds(attemptedIds);
      toast.error(getErrorMessage(error, "Failed to save photos"));
    },
  });

  useEffect(() => {
    onPendingChange?.(save.isPending || failedIds !== null);
  }, [save.isPending, failedIds, onPendingChange]);

  const { data: existingMedia, isLoading } = trpc.upload.getListingMedia.useQuery(
    { listingId },
    { refetchOnWindowFocus: false }
  );

  const initialMediaIds = useMemo(
    () => existingMedia?.map((m) => m.id) ?? [],
    [existingMedia]
  );

  // Sync Zustand store when media data loads
  const mediaCount = existingMedia?.length ?? 0;
  useEffect(() => {
    if (existingMedia) {
      markListingHasPhotos(listingId, mediaCount);
    }
  }, [existingMedia, listingId, mediaCount, markListingHasPhotos]);

  const handleImagesChange = useCallback(
    (newMediaIds: string[]) => {
      setFailedIds(null);
      if (save.isPending) {
        queuedIdsRef.current = newMediaIds;
        return;
      }
      save.mutate({ id: listingId, data: { mediaIds: newMediaIds } });
    },
    [listingId, save]
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PhotoUpload
        listingId={listingId}
        onImagesChange={handleImagesChange}
        initialMediaIds={initialMediaIds}
      />
      <div className="flex flex-wrap items-center gap-3 text-sm" role="status" aria-live="polite">
        {save.isPending ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Saving photos automatically...
          </span>
        ) : failedIds !== null ? (
          <div className="flex items-center gap-2 text-destructive">
            <span>Photo changes could not be saved.</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                save.mutate({ id: listingId, data: { mediaIds: failedIds } });
              }}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Retry Save
            </Button>
          </div>
        ) : lastSavedCount !== null ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Photos auto-saved ({lastSavedCount})
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            Photos save automatically as soon as you upload, reorder, or remove them.
          </span>
        )}
      </div>
    </div>
  );
}
