"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatSqFt } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { ArrowRight, ChevronLeft, ChevronRight, Package } from "lucide-react";

function subscribeReducedMotion(onStoreChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export function PremiumHeroBanner() {
  const { data: premiumListings } = trpc.promotion.getPremiumHero.useQuery();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const listingsCount = premiumListings?.length ?? 0;

  const goNext = useCallback(() => {
    if (listingsCount > 0) {
      setActiveIndex((prev) => (prev + 1) % listingsCount);
    }
  }, [listingsCount]);

  const goPrev = useCallback(() => {
    if (listingsCount > 0) {
      setActiveIndex((prev) => (prev - 1 + listingsCount) % listingsCount);
    }
  }, [listingsCount]);

  // Auto-rotate every 5 seconds unless paused or reduced motion requested
  useEffect(() => {
    if (listingsCount <= 1 || isPaused || prefersReducedMotion) return;
    const interval = setInterval(goNext, 5000);
    return () => clearInterval(interval);
  }, [goNext, isPaused, listingsCount, prefersReducedMotion]);

  if (!premiumListings || premiumListings.length === 0) {
    return null;
  }

  const listing = premiumListings[activeIndex];
  if (!listing) return null;

  const lotValue = listing.askPricePerSqFt * listing.totalSqFt;
  const imageUrl = listing.media?.[0]?.url;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured premium listings"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative overflow-hidden bg-gradient-to-r from-purple-900/90 to-primary/80 text-white"
    >
      <div className="container mx-auto px-4 py-12 md:py-16">
        <div className="flex flex-col md:flex-row items-center gap-8">
          {/* Image */}
          <div className="w-full md:w-1/2 aspect-[16/9] rounded-lg overflow-hidden bg-black/20 relative">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt={listing.title}
                fill
                className="object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center">
                <Package className="h-16 w-16 opacity-50" aria-hidden="true" />
              </div>
            )}
          </div>

          {/* Content */}
          <div className="w-full md:w-1/2">
            <Badge className="bg-purple-500/30 text-purple-100 border-purple-400/50 mb-3">
              Premium Listing
            </Badge>
            <h2 className="text-2xl md:text-3xl font-bold mb-3 line-clamp-2">
              {listing.title}
            </h2>
            <div className="flex items-center gap-4 mb-4 text-white/80">
              <span className="text-xl font-bold text-white">
                {formatCurrency(listing.askPricePerSqFt)}/sq ft
              </span>
              <span>{formatSqFt(listing.totalSqFt)}</span>
              <span>Lot: {formatCurrency(lotValue)}</span>
            </div>
            {listing.seller && (
              <p className="text-sm text-white/80 mb-4">
                by {listing.seller.displayName}
              </p>
            )}
            <Button
              asChild
              size="lg"
              className="bg-white text-primary hover:bg-white/90"
            >
              <Link href={`/listings/${listing.slug || listing.id}`}>
                View Listing
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Navigation */}
        {listingsCount > 1 && (
          <div className="flex items-center justify-center gap-3 mt-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous featured listing"
              className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
              onClick={goPrev}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <div className="flex gap-1.5" role="group" aria-label="Slide indicators">
              {premiumListings.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`View featured listing ${idx + 1} of ${listingsCount}`}
                  aria-current={idx === activeIndex ? "true" : undefined}
                  className={cn(
                    "h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                    idx === activeIndex
                      ? "w-6 bg-white"
                      : "w-2 bg-white/40 hover:bg-white/60"
                  )}
                  onClick={() => setActiveIndex(idx)}
                />
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next featured listing"
              className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
              onClick={goNext}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
