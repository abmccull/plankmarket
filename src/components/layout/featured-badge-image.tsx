"use client";

import { useEffect, useRef, useState } from "react";

type FeaturedBadgeImageProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  fallbackLabel: string;
};

export function FeaturedBadgeImage({
  src,
  alt,
  width,
  height,
  fallbackLabel,
}: FeaturedBadgeImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) {
      return;
    }

    const markFailedIfEmpty = () => {
      if (image.naturalWidth === 0) {
        setFailed(true);
      }
    };

    if (image.complete) {
      markFailedIfEmpty();
      return;
    }

    const timeoutId = window.setTimeout(markFailedIfEmpty, 4000);
    return () => window.clearTimeout(timeoutId);
  }, [src]);

  if (failed) {
    return fallbackLabel;
  }

  return (
    // Directory checkers look for the published <img> embed, so these
    // stay plain images instead of next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imageRef}
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className="h-9 w-auto max-w-[9.5rem] object-contain opacity-80"
      onError={() => setFailed(true)}
    />
  );
}
