import zipcodes from "zipcodes";
import { hasReviewedWaterproofSpecification } from "@/lib/product-specifications";
import { getDirectPurchaseUnitPrice } from "@/lib/listing-pricing";
import type { SearchFilters } from "@/types";

const WIDTH_TOLERANCE = 0.1;
const THICKNESS_TOLERANCE = 0.005;
const WEAR_LAYER_TOLERANCE = 0.02;
const EARTH_RADIUS_MILES = 3_959;
const PLACEHOLDER_ADDRESS_VALUES = new Set(["pending verification"]);

export interface SavedSearchMatchWarehouse {
  id?: string | null;
  sellerId?: string | null;
  active?: boolean | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  contactName?: string | null;
  phone?: string | null;
}

export interface SavedSearchMatchListing {
  title: string;
  description?: string | null;
  materialType: string;
  species?: string | null;
  colorFamily?: string | null;
  finish?: string | null;
  width?: number | null;
  thickness?: number | null;
  wearLayer?: number | null;
  askPricePerSqFt: number;
  buyNowPrice?: number | null;
  condition?: string | null;
  locationState?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  certifications?: readonly string[] | null;
  totalSqFt: number;
  brand?: string | null;
  modelNumber?: string | null;
  sellerId?: string | null;
  sellerVerificationStatus?: string | null;
  businessAddress?: string | null;
  phone?: string | null;
  warehouseId?: string | null;
  warehouse?: SavedSearchMatchWarehouse | null;
  locationCity?: string | null;
  locationZip?: string | null;
  freightClass?: string | null;
  totalPallets?: number | null;
  sqFtPerBox?: number | null;
  boxesPerPallet?: number | null;
  palletWeight?: number | null;
  palletLength?: number | null;
  palletWidth?: number | null;
  palletHeight?: number | null;
  waterResistance?: string | null;
  specificationProvenance?: string | null;
  specificationReviewedAt?: Date | string | null;
  specificationEvidenceId?: string | null;
  fullLotOnly?: boolean | null;
}

function hasText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidOriginAddress(value: string | null | undefined): boolean {
  const normalized = value?.trim();
  if (!normalized) return false;
  return !PLACEHOLDER_ADDRESS_VALUES.has(normalized.toLowerCase());
}

function isValidOriginPhone(value: string | null | undefined): boolean {
  return (value?.trim().length ?? 0) >= 7;
}

function isPublicFreightQuoteReady(listing: SavedSearchMatchListing): boolean {
  const hasListingFreightFields = Boolean(
    listing.palletWeight != null &&
      listing.palletLength != null &&
      listing.palletWidth != null &&
      listing.palletHeight != null &&
      hasText(listing.locationZip) &&
      hasText(listing.locationCity) &&
      hasText(listing.locationState) &&
      hasText(listing.freightClass) &&
      listing.totalPallets != null &&
      listing.sqFtPerBox != null &&
      listing.boxesPerPallet != null,
  );
  if (!hasListingFreightFields) {
    return false;
  }

  if (listing.warehouseId || listing.warehouse) {
    const warehouse = listing.warehouse;
    return Boolean(
      warehouse &&
        warehouse.active === true &&
        (!listing.warehouseId || !warehouse.id || warehouse.id === listing.warehouseId) &&
        (!listing.sellerId || !warehouse.sellerId || warehouse.sellerId === listing.sellerId) &&
        isValidOriginAddress(warehouse.address) &&
        hasText(warehouse.city) &&
        hasText(warehouse.state) &&
        hasText(warehouse.zip) &&
        hasText(warehouse.contactName) &&
        isValidOriginPhone(warehouse.phone),
    );
  }

  return (
    isValidOriginAddress(listing.businessAddress) &&
    isValidOriginPhone(listing.phone)
  );
}

function includesSelected(
  selected: readonly (string | number)[] | undefined,
  value: string | number | null | undefined,
): boolean {
  return !selected?.length || (value != null && selected.includes(value));
}

function matchesNumericSelection(
  selected: readonly number[] | undefined,
  value: number | null | undefined,
  tolerance: number,
): boolean {
  return (
    !selected?.length ||
    (value != null &&
      selected.some((candidate) => Math.abs(candidate - value) <= tolerance))
  );
}

function matchesWidthSelection(
  selected: readonly number[] | undefined,
  value: number | null | undefined,
): boolean {
  return (
    !selected?.length ||
    (value != null &&
      selected.some((candidate) =>
        candidate === 9
          ? value >= 9
          : Math.abs(candidate - value) <= WIDTH_TOLERANCE,
      ))
  );
}

function distanceMiles(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const latDelta = toRadians(to.latitude - from.latitude);
  const lngDelta = toRadians(to.longitude - from.longitude);
  const fromLat = toRadians(from.latitude);
  const toLat = toRadians(to.latitude);
  const haversine =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(fromLat) *
      Math.cos(toLat) *
      Math.sin(lngDelta / 2) ** 2;

  return (
    2 *
    EARTH_RADIUS_MILES *
    Math.asin(Math.min(1, Math.sqrt(haversine)))
  );
}

/**
 * In-process counterpart to the public catalog filters. It is used for the
 * event-driven one-listing/one-event saved-search path, where loading the new
 * listing once and matching all instant searches is cheaper than issuing one
 * listing query per saved search.
 */
export function listingMatchesSavedSearch(
  listing: SavedSearchMatchListing,
  filters: SearchFilters,
): boolean {
  if (filters.query?.trim()) {
    const tokens = [
      ...new Set(filters.query.trim().toLocaleLowerCase().split(/\s+/)),
    ];
    const searchable = [
      listing.title,
      listing.description,
      listing.brand,
      listing.species,
      listing.modelNumber,
    ]
      .filter((value): value is string => typeof value === "string")
      .join(" ")
      .toLocaleLowerCase();
    if (!tokens.every((token) => searchable.includes(token))) return false;
  }

  if (!includesSelected(filters.materialType, listing.materialType)) {
    return false;
  }
  if (!includesSelected(filters.species, listing.species)) return false;
  if (!includesSelected(filters.colorFamily, listing.colorFamily)) return false;
  if (!includesSelected(filters.finishType, listing.finish)) return false;
  if (!includesSelected(filters.condition, listing.condition)) return false;
  if (!includesSelected(filters.state, listing.locationState)) return false;

  if (
    !matchesWidthSelection(filters.width, listing.width) ||
    !matchesNumericSelection(
      filters.thickness,
      listing.thickness,
      THICKNESS_TOLERANCE,
    ) ||
    !matchesNumericSelection(
      filters.wearLayer,
      listing.wearLayer,
      WEAR_LAYER_TOLERANCE,
    )
  ) {
    return false;
  }

  if (filters.certifications?.length) {
    const listingCertifications = new Set(listing.certifications ?? []);
    if (
      !filters.certifications.some((certification) =>
        listingCertifications.has(certification),
      )
    ) {
      return false;
    }
  }

  const directPurchaseUnitPrice = getDirectPurchaseUnitPrice(listing);
  if (
    filters.priceMin !== undefined &&
    directPurchaseUnitPrice < filters.priceMin
  ) {
    return false;
  }
  if (
    filters.priceMax !== undefined &&
    directPurchaseUnitPrice > filters.priceMax
  ) {
    return false;
  }

  if (
    filters.minLotSize !== undefined &&
    listing.totalSqFt < filters.minLotSize
  ) {
    return false;
  }
  if (
    filters.maxLotSize !== undefined &&
    listing.totalSqFt > filters.maxLotSize
  ) {
    return false;
  }

  if (
    filters.sellerVerified === true &&
    listing.sellerVerificationStatus !== "verified"
  ) {
    return false;
  }

  if (filters.waterproofRequired === true && !hasReviewedWaterproofSpecification(listing)) return false;

  if (filters.freightReady === true && !isPublicFreightQuoteReady(listing)) {
    return false;
  }

  if (
    filters.fullLotOnly !== undefined &&
    Boolean(listing.fullLotOnly) !== filters.fullLotOnly
  ) {
    return false;
  }

  if (
    filters.buyerZip &&
    filters.maxDistance !== undefined &&
    filters.maxDistance > 0
  ) {
    const origin = zipcodes.lookup(filters.buyerZip);
    if (
      origin &&
      (listing.locationLat == null ||
        listing.locationLng == null ||
        distanceMiles(origin, {
          latitude: listing.locationLat,
          longitude: listing.locationLng,
        }) > filters.maxDistance)
    ) {
      return false;
    }
  }

  return true;
}
