"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, Package, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface MediaItem {
  id: string;
  url: string;
  altText?: string | null;
}

export function ImageGallery({
  media,
  title,
}: {
  media: MediaItem[] | null | undefined;
  title: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const count = media?.length ?? 0;

  const goToPrevious = useCallback(() => {
    if (count <= 1) return;
    setSelectedIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const goToNext = useCallback(() => {
    if (count <= 1) return;
    setSelectedIndex((prev) => (prev + 1) % count);
  }, [count]);

  useEffect(() => {
    if (!lightboxOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxOpen(false);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goToPrevious();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goToNext();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [lightboxOpen, goToPrevious, goToNext]);

  if (!media || media.length === 0) {
    return (
      <div className="aspect-[16/9] bg-muted rounded-xl overflow-hidden flex items-center justify-center">
        <Package className="h-16 w-16 text-muted-foreground/50" />
      </div>
    );
  }

  const safeIndex = Math.min(selectedIndex, media.length - 1);
  const selectedImage = media[safeIndex];

  return (
    <div className="space-y-3">
      <div className="aspect-[16/9] bg-muted rounded-xl overflow-hidden relative group">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className="relative block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          aria-label={`Zoom photo ${safeIndex + 1} of ${media.length} for ${title}`}
        >
          <Image
            src={selectedImage.url}
            alt={selectedImage.altText || title}
            fill
            sizes="(max-width: 1024px) 100vw, 66vw"
            className="object-cover"
            priority
          />
        </button>

        {media.length > 1 && (
          <>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={goToPrevious}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/85 hover:bg-background shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={goToNext}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/85 hover:bg-background shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </>
        )}

        <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-2">
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white tabular-nums">
            {safeIndex + 1} / {media.length}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white">
            <Expand className="h-3 w-3" aria-hidden="true" />
            Zoom
          </span>
        </div>
      </div>

      {media.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2">
          {media.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelectedIndex(i)}
              aria-label={`View photo ${i + 1} of ${media.length}`}
              aria-current={i === safeIndex ? "true" : undefined}
              className={cn(
                "h-20 w-20 rounded-md bg-muted overflow-hidden shrink-0 relative ring-offset-background transition-all",
                i === safeIndex
                  ? "ring-2 ring-primary ring-offset-2"
                  : "opacity-70 hover:opacity-100",
              )}
            >
              <Image
                src={img.url}
                alt={img.altText || `${title} ${i + 1}`}
                fill
                sizes="80px"
                className="object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo gallery for ${title}`}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxOpen(false);
            }
          }}
        >
          <div className="flex items-center justify-between text-white pb-3">
            <span className="text-sm font-medium tabular-nums">
              {safeIndex + 1} / {media.length}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close photo viewer"
              className="text-white hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>

          <div
            className="relative flex-1 min-h-0 flex items-center justify-center"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setLightboxOpen(false);
              }
            }}
          >
            {media.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={goToPrevious}
                aria-label="Previous photo"
                className="absolute left-0 sm:left-2 z-10 h-11 w-11 rounded-full bg-black/50 text-white hover:bg-white/20 hover:text-white"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </Button>
            )}

            <div className="relative h-full w-full max-w-5xl">
              <Image
                src={selectedImage.url}
                alt={selectedImage.altText || title}
                fill
                sizes="100vw"
                className="object-contain"
              />
            </div>

            {media.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={goToNext}
                aria-label="Next photo"
                className="absolute right-0 sm:right-2 z-10 h-11 w-11 rounded-full bg-black/50 text-white hover:bg-white/20 hover:text-white"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </Button>
            )}
          </div>

          {media.length > 1 && (
            <div className="mt-4 flex justify-center gap-2 overflow-x-auto pb-1">
              {media.map((img, i) => (
                <button
                  key={`lightbox-${img.id}`}
                  type="button"
                  onClick={() => setSelectedIndex(i)}
                  aria-label={`Select photo ${i + 1} of ${media.length}`}
                  className={cn(
                    "relative h-14 w-14 shrink-0 overflow-hidden rounded-md transition-all",
                    i === safeIndex
                      ? "ring-2 ring-white opacity-100"
                      : "opacity-55 hover:opacity-90",
                  )}
                >
                  <Image
                    src={img.url}
                    alt={img.altText || `${title} ${i + 1}`}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

