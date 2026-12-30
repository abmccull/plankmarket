import { featuredBadges, type FeaturedBadge } from "@/config/featured-badges";
import { FeaturedBadgeImage } from "@/components/layout/featured-badge-image";

function hasBadgeImage(
  badge: FeaturedBadge,
): badge is FeaturedBadge & {
  imgSrc: string;
  width: number;
  height: number;
  alt: string;
} {
  return Boolean(badge.imgSrc && badge.width && badge.height && badge.alt);
}

export function FeaturedBadgeStrip() {
  return (
    <nav aria-label="Featured on" className="mt-8 border-t pt-6">
      <p className="mb-3 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Featured on
      </p>
      <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        {featuredBadges.map((badge) => (
          <li key={badge.name}>
            <a
              href={badge.href}
              target="_blank"
              rel="noopener"
              className="inline-flex h-9 items-center text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {hasBadgeImage(badge) ? (
                <FeaturedBadgeImage
                  src={badge.imgSrc}
                  alt={badge.alt}
                  width={badge.width}
                  height={badge.height}
                  fallbackLabel={badge.name}
                />
              ) : (
                badge.name
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
