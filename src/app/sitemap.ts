import type { MetadataRoute } from "next";
import { getAllContent } from "@/lib/blog";
import { listPublicListingSitemapEntries } from "@/server/public/listing-reads";

export const revalidate = 3600;

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://www.plankmarket.com";

const MATERIAL_TYPES = ["hardwood", "engineered", "laminate", "vinyl_lvp", "bamboo", "tile"] as const;
const CONDITIONS = [
  "new_overstock",
  "discontinued",
  "closeout",
  "slight_damage",
  "seconds",
  "remnants",
  "returns",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static marketing pages (exclude noindex legal pages /terms & /privacy)
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}`, lastModified: new Date(), changeFrequency: "daily", priority: 1.0 },
    { url: `${BASE_URL}/listings`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.9 },
    { url: `${BASE_URL}/for-sellers`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/for-buyers`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/pro`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/blog`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/tools/carrying-cost-calculator`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/faq`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/pricing`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/how-it-works`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE_URL}/seller-guide`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE_URL}/about`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE_URL}/contact`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.2 },
  ];

  // Flooring hub pages (material type & condition category pages)
  const flooringHubPages: MetadataRoute.Sitemap = [
    ...MATERIAL_TYPES.map((materialType) => ({
      url: `${BASE_URL}/flooring/${materialType}`,
      lastModified: new Date(),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...CONDITIONS.map((condition) => ({
      url: `${BASE_URL}/flooring/condition/${condition}`,
      lastModified: new Date(),
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];

  // Blog pages
  let blogPages: MetadataRoute.Sitemap = [];
  try {
    blogPages = getAllContent().map((post) => ({
      url: `${BASE_URL}/blog/${post.slug}`,
      lastModified: new Date(post.publishDate),
      changeFrequency: "monthly" as const,
      priority: post.type === "pillar" ? 0.7 : 0.6,
    }));
  } catch (error) {
    console.error("[sitemap] Failed to load blog content:", error);
  }

  // Dynamic listing pages
  let listingPages: MetadataRoute.Sitemap = [];
  try {
    const entries = await listPublicListingSitemapEntries();
    listingPages = entries.map((listing) => ({
      url: `${BASE_URL}/listings/${listing.slug || listing.id}`,
      lastModified: new Date(listing.updatedAt ?? listing.createdAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));
    console.log(`[sitemap] Successfully loaded ${listingPages.length} listing entries`);
  } catch (error) {
    console.error("[sitemap] Failed to load listing entries:", error);
  }

  return [...staticPages, ...flooringHubPages, ...blogPages, ...listingPages];
}
