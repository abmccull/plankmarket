import { cache } from "react";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createServerCaller } from "@/lib/trpc/server";
import { ListingCard } from "@/components/search/listing-card";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { parseFlooringHubPage } from "@/lib/marketplace/flooring-hub-canonical";

export const revalidate = 1800; // 30 minutes

const conditionLabels: Record<string, string> = {
  new_overstock: "New Overstock",
  discontinued: "Discontinued",
  closeout: "Closeout",
  slight_damage: "Slight Damage",
  seconds: "Seconds",
  remnants: "Remnants",
  returns: "Returns",
};

const conditionDescriptions: Record<string, string> = {
  new_overstock: "Shop new overstock flooring at below-wholesale prices. These are brand-new, unused materials from overproduction and excess inventory.",
  discontinued: "Find discontinued flooring lines at liquidation prices. Perfect for matching existing floors or scoring premium materials at deep discounts.",
  closeout: "Browse closeout flooring deals from manufacturers and distributors clearing inventory. Premium materials at fraction of retail price.",
  slight_damage: "Discover slightly damaged flooring at steep discounts. Minor cosmetic imperfections that don't affect installation or performance.",
  seconds: "Shop factory seconds flooring. Minor cosmetic variations from manufacturing — same quality, lower price.",
  remnants: "Find flooring remnants and partial lots. Ideal for smaller projects, repairs, and accent installations.",
  returns: "Browse returned flooring inventory at discounted prices. Customer returns and overorders include seller verification status on each listing.",
};

const validConditions = [
  "new_overstock",
  "discontinued",
  "closeout",
  "slight_damage",
  "seconds",
  "remnants",
  "returns",
] as const;

type ValidCondition = (typeof validConditions)[number];

const CONDITION_HUB_PAGE_SIZE = 24;

function isValidCondition(value: string): value is ValidCondition {
  return (validConditions as readonly string[]).includes(value);
}

const getConditionListings = cache(
  async (condition: ValidCondition, page: number) => {
    const trpc = await createServerCaller();
    return trpc.listing.list({
      condition: [condition],
      page,
      limit: CONDITION_HUB_PAGE_SIZE,
      sort: "date_newest",
    });
  },
);

interface ConditionPageProps {
  params: Promise<{ condition: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata(
  props: ConditionPageProps,
): Promise<Metadata> {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { condition } = params;

  if (!isValidCondition(condition)) {
    return {
      title: "Category Not Found",
      robots: { index: false, follow: true },
    };
  }

  const page = parseFlooringHubPage(searchParams.page);
  const label = conditionLabels[condition];
  const description = conditionDescriptions[condition];

  let hasListingsOnPage = page <= 1;
  if (page >= 2) {
    const result = await getConditionListings(condition, page);
    hasListingsOnPage = result.items.length > 0;
  }

  const basePath = `/flooring/condition/${condition}`;
  const canonical =
    page >= 2 && hasListingsOnPage ? `${basePath}?page=${page}` : basePath;
  const titleBase = `${label} Flooring for Sale`;
  const title =
    page >= 2 && hasListingsOnPage ? `${titleBase} | Page ${page}` : titleBase;

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      title: `${titleBase} | PlankMarket`,
      description,
      type: "website",
    },
  };
}

export default async function ConditionPage(props: ConditionPageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { condition } = params;

  // Validate condition type
  if (!isValidCondition(condition)) {
    notFound();
  }

  const page = parseFlooringHubPage(searchParams.page);
  const limit = CONDITION_HUB_PAGE_SIZE;

  // Fetch listings server-side (shared with generateMetadata via React.cache)
  const result = await getConditionListings(condition, page);

  const label = conditionLabels[condition];
  const description = conditionDescriptions[condition];
  const BASE_URL = (
    process.env.NEXT_PUBLIC_APP_URL || "https://www.plankmarket.com"
  ).replace(/\/$/, "");

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: BASE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Flooring",
        item: `${BASE_URL}/listings`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: label,
        item: `${BASE_URL}/flooring/condition/${condition}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <div className="container mx-auto px-4 py-8">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Flooring", href: "/listings" },
            { label },
          ]}
        />

        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display text-4xl tracking-tight mb-4">
            {label} Flooring
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl">
            {description}
          </p>
        </div>

        {/* Results count */}
        {result.total > 0 && (
          <div className="mb-6 text-sm text-muted-foreground">
            Showing {(page - 1) * limit + 1}-{Math.min(page * limit, result.total)} of {result.total}{result.totalIsExact ? "" : "+"} listings
          </div>
        )}

        {/* Listings Grid */}
        {result.items.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-12">
            {result.items.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        ) : (
          <div className="text-center py-16">
            <p className="text-xl text-muted-foreground mb-4">
              No {label.toLowerCase()} listings available at the moment.
            </p>
            <Button asChild variant="outline">
              <Link href="/listings">Browse All Listings</Link>
            </Button>
          </div>
        )}

        {/* Pagination */}
        {result.totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="flex items-center justify-center gap-2"
          >
            {page > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={
                    page - 1 === 1
                      ? `/flooring/condition/${condition}`
                      : `/flooring/condition/${condition}?page=${page - 1}`
                  }
                >
                  <ChevronLeft className="h-4 w-4 mr-1" aria-hidden="true" />
                  Previous
                </Link>
              </Button>
            )}

            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, result.totalPages) }, (_, i) => {
                let pageNum: number;
                if (result.totalPages <= 5) {
                  pageNum = i + 1;
                } else if (page <= 3) {
                  pageNum = i + 1;
                } else if (page >= result.totalPages - 2) {
                  pageNum = result.totalPages - 4 + i;
                } else {
                  pageNum = page - 2 + i;
                }

                return (
                  <Button
                    key={pageNum}
                    asChild
                    variant={pageNum === page ? "default" : "outline"}
                    size="sm"
                  >
                    <Link
                      href={
                        pageNum === 1
                          ? `/flooring/condition/${condition}`
                          : `/flooring/condition/${condition}?page=${pageNum}`
                      }
                      aria-current={pageNum === page ? "page" : undefined}
                    >
                      {pageNum}
                    </Link>
                  </Button>
                );
              })}
            </div>

            {page < result.totalPages && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/flooring/condition/${condition}?page=${page + 1}`}>
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </nav>
        )}
      </div>
    </>
  );
}

