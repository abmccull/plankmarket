import type { Database } from "@/server/db";
import { and, eq } from "drizzle-orm";
import { listings, orders } from "@/server/db/schema";

type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];
type ListingInventoryStatus = "active" | "sold";

const INVENTORY_QUANTITY_SCALE = 10_000;
const INVENTORY_QUANTITY_TOLERANCE = 1 / INVENTORY_QUANTITY_SCALE;
export const QUANTITY_TOLERANCE_SQFT = INVENTORY_QUANTITY_TOLERANCE;

interface ReleaseReservedInventoryInput {
  db: DbExecutor;
  orderId: string;
  reason: string;
}

interface ReleaseReservedInventoryResult {
  released: boolean;
  reason: string;
}

interface ReserveListingInventoryInput {
  db: DbExecutor;
  listingId: string;
  availableQuantity: number;
  reservedQuantity: number;
  currentPallets?: number | null;
  reservedAt?: Date;
}

export interface ListingInventoryReservation {
  remainingQuantity: number;
  remainingPallets?: number | null;
  status: ListingInventoryStatus;
}

function roundQuantity(value: number): number {
  return Math.round(value * INVENTORY_QUANTITY_SCALE) / INVENTORY_QUANTITY_SCALE;
}

function assertValidQuantity(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite, non-negative number`);
  }
}

/**
 * Returns the effective minimum order quantity in sq ft.
 * When remaining inventory is positive but already smaller than the listing's
 * configured MOQ, buyers are allowed to purchase the entire remaining lot so
 * residual inventory does not deadlock.
 */
export function getEffectiveMinimumOrderQuantitySqFt(params: {
  moqSqFt: number;
  availableTotalSqFt: number;
}): number {
  if (!Number.isFinite(params.moqSqFt) || params.moqSqFt <= 0) {
    return 0;
  }
  if (
    Number.isFinite(params.availableTotalSqFt) &&
    params.availableTotalSqFt > INVENTORY_QUANTITY_TOLERANCE &&
    params.availableTotalSqFt < params.moqSqFt - INVENTORY_QUANTITY_TOLERANCE
  ) {
    return params.availableTotalSqFt;
  }
  return params.moqSqFt;
}

export function resolveListingMinimumOrderQuantitySqFt(listing: {
  moq: number | null;
  moqUnit: "pallets" | "sqft" | null;
  sqFtPerBox: number | null;
  boxesPerPallet: number | null;
  totalSqFt: number;
}): number {
  const configuredMoqSqFt =
    !listing.moq || listing.moq <= 0
      ? 0
      : listing.moqUnit === "pallets"
        ? listing.moq *
          (listing.sqFtPerBox ?? 20) *
          (listing.boxesPerPallet ?? 30)
        : listing.moq;

  return getEffectiveMinimumOrderQuantitySqFt({
    moqSqFt: configuredMoqSqFt,
    availableTotalSqFt: Number(listing.totalSqFt),
  });
}

export function calculatePalletsAfterReservation(params: {
  currentPallets: number | null | undefined;
  availableQuantity: number;
  remainingQuantity: number;
}): number | null | undefined {
  if (params.currentPallets == null) {
    return params.currentPallets;
  }
  if (params.remainingQuantity <= INVENTORY_QUANTITY_TOLERANCE) {
    return 0;
  }
  if (params.currentPallets <= 0 || params.availableQuantity <= 0) {
    return Math.max(1, params.currentPallets);
  }
  const scaled = Math.round(
    (params.currentPallets * params.remainingQuantity) /
      params.availableQuantity,
  );
  return Math.max(1, scaled);
}

export function calculatePalletsAfterRelease(params: {
  currentPallets: number | null | undefined;
  availableQuantity: number;
  restoredQuantity: number;
  listingStatus: string;
  sqFtPerBox?: number | null;
  boxesPerPallet?: number | null;
  reservedPallets?: number | null;
}): number | null | undefined {
  if (params.currentPallets == null) {
    return params.currentPallets;
  }
  if (params.restoredQuantity <= INVENTORY_QUANTITY_TOLERANCE) {
    return 0;
  }
  // Legacy sold listing that never zeroed out availableQuantity — do not double pallets.
  if (
    params.listingStatus === "sold" &&
    params.availableQuantity > INVENTORY_QUANTITY_TOLERANCE
  ) {
    return Math.max(1, params.currentPallets);
  }
  if (params.reservedPallets && params.reservedPallets > 0) {
    return Math.max(1, params.currentPallets + params.reservedPallets);
  }
  if (
    params.currentPallets > 0 &&
    params.availableQuantity > INVENTORY_QUANTITY_TOLERANCE
  ) {
    const scaled = Math.round(
      (params.currentPallets * params.restoredQuantity) /
        params.availableQuantity,
    );
    return Math.max(1, scaled);
  }
  if (
    params.sqFtPerBox &&
    params.sqFtPerBox > 0 &&
    params.boxesPerPallet &&
    params.boxesPerPallet > 0
  ) {
    return Math.max(
      1,
      Math.ceil(
        params.restoredQuantity / (params.sqFtPerBox * params.boxesPerPallet),
      ),
    );
  }
  return Math.max(1, params.currentPallets);
}

/**
 * Calculates the available inventory persisted on a listing after checkout.
 * A full-lot reservation must persist zero availability. Keeping the original
 * quantity on a sold listing causes a later cancellation to add the same
 * inventory a second time.
 */
export function calculateInventoryAfterReservation(params: {
  availableQuantity: number;
  reservedQuantity: number;
}): ListingInventoryReservation {
  assertValidQuantity(params.availableQuantity, "Available quantity");
  assertValidQuantity(params.reservedQuantity, "Reserved quantity");

  if (params.reservedQuantity <= 0) {
    throw new Error("Reserved quantity must be greater than zero");
  }

  if (
    params.reservedQuantity >
    params.availableQuantity + INVENTORY_QUANTITY_TOLERANCE
  ) {
    throw new Error("Reserved quantity exceeds available inventory");
  }

  const roundedRemainingQuantity = Math.max(
    0,
    roundQuantity(params.availableQuantity - params.reservedQuantity),
  );
  const isSold =
    roundedRemainingQuantity <= INVENTORY_QUANTITY_TOLERANCE;
  const remainingQuantity = isSold ? 0 : roundedRemainingQuantity;

  return {
    remainingQuantity,
    status: isSold ? "sold" : "active",
  };
}

export function calculateInventoryAfterRelease(params: {
  availableQuantity: number;
  reservedQuantity: number;
  listingStatus: string;
}): number {
  assertValidQuantity(params.availableQuantity, "Available quantity");
  assertValidQuantity(params.reservedQuantity, "Reserved quantity");

  // Orders created before full-lot reservations began persisting zero left the
  // original quantity on a sold listing. In that legacy state the inventory is
  // already present and must only be reopened, not added again.
  if (
    params.listingStatus === "sold" &&
    params.availableQuantity > INVENTORY_QUANTITY_TOLERANCE
  ) {
    return roundQuantity(params.availableQuantity);
  }

  return roundQuantity(params.availableQuantity + params.reservedQuantity);
}

export async function reserveListingInventory({
  db,
  listingId,
  availableQuantity,
  reservedQuantity,
  currentPallets,
  reservedAt = new Date(),
}: ReserveListingInventoryInput): Promise<ListingInventoryReservation> {
  const nextInventory = calculateInventoryAfterReservation({
    availableQuantity,
    reservedQuantity,
  });
  const nextPallets = calculatePalletsAfterReservation({
    currentPallets,
    availableQuantity,
    remainingQuantity: nextInventory.remainingQuantity,
  });

  const [updated] = await db
    .update(listings)
    .set({
      totalSqFt: nextInventory.remainingQuantity,
      ...(nextPallets !== undefined ? { totalPallets: nextPallets } : {}),
      status: nextInventory.status,
      soldAt: nextInventory.status === "sold" ? reservedAt : null,
      updatedAt: reservedAt,
    })
    .where(
      and(
        eq(listings.id, listingId),
        eq(listings.status, "active"),
        eq(listings.totalSqFt, availableQuantity),
      ),
    )
    .returning({ id: listings.id });

  if (!updated) {
    throw new Error(
      "Listing inventory changed while the checkout reservation was being created",
    );
  }

  return {
    ...nextInventory,
    ...(nextPallets !== undefined ? { remainingPallets: nextPallets } : {}),
  };
}

export async function releaseReservedInventory({
  db,
  orderId,
  reason,
}: ReleaseReservedInventoryInput): Promise<ReleaseReservedInventoryResult> {
  const execute = async (tx: DbExecutor) => {
    const [row] = await tx
      .select({
        orderId: orders.id,
        listingId: orders.listingId,
        quantitySqFt: orders.quantitySqFt,
        orderStatus: orders.status,
        orderNotes: orders.notes,
        inventoryReleasedAt: orders.inventoryReleasedAt,
        shippingBookingSnapshot: orders.shippingBookingSnapshot,
        listingTotalSqFt: listings.totalSqFt,
        listingTotalPallets: listings.totalPallets,
        listingSqFtPerBox: listings.sqFtPerBox,
        listingBoxesPerPallet: listings.boxesPerPallet,
        listingExpiresAt: listings.expiresAt,
        listingStatus: listings.status,
      })
      .from(orders)
      .innerJoin(
        listings,
        and(eq(listings.id, orders.listingId), eq(orders.id, orderId)),
      )
      .for("update");

    if (!row) {
      return { released: false, reason: "order_not_found" };
    }

    if (row.inventoryReleasedAt) {
      return { released: false, reason: "already_released" };
    }

    if (row.orderStatus === "delivered") {
      return { released: false, reason: "order_already_delivered" };
    }

    if (row.orderStatus !== "cancelled" && row.orderStatus !== "refunded") {
      return { released: false, reason: "order_not_releasable" };
    }

    const now = new Date();
    const availableQuantity = Number(row.listingTotalSqFt);
    const restoredTotalSqFt = calculateInventoryAfterRelease({
      availableQuantity,
      reservedQuantity: Number(row.quantitySqFt),
      listingStatus: row.listingStatus,
    });
    const reservedPallets =
      row.shippingBookingSnapshot?.lineItems?.reduce(
        (sum, item) => sum + (Number.isFinite(item.units) ? item.units : 0),
        0,
      ) ?? null;
    const restoredTotalPallets = calculatePalletsAfterRelease({
      currentPallets: row.listingTotalPallets,
      availableQuantity,
      restoredQuantity: restoredTotalSqFt,
      listingStatus: row.listingStatus,
      sqFtPerBox: row.listingSqFtPerBox,
      boxesPerPallet: row.listingBoxesPerPallet,
      reservedPallets,
    });
    const isListingExpired =
      row.listingExpiresAt != null &&
      new Date(row.listingExpiresAt).getTime() <= now.getTime();
    const shouldReopenListing =
      row.listingStatus === "sold" &&
      restoredTotalSqFt > 0 &&
      !isListingExpired;
    const nextListingStatus = shouldReopenListing
      ? "active"
      : row.listingStatus === "sold" && isListingExpired
        ? "expired"
        : row.listingStatus;

    await tx
      .update(listings)
      .set({
        totalSqFt: restoredTotalSqFt,
        ...(restoredTotalPallets !== undefined
          ? { totalPallets: restoredTotalPallets }
          : {}),
        status: nextListingStatus,
        soldAt: shouldReopenListing ? null : undefined,
        updatedAt: now,
      })
      .where(eq(listings.id, row.listingId));

    const releaseNote = `[Inventory released: ${reason}]`;
    await tx
      .update(orders)
      .set({
        inventoryReleasedAt: now,
        updatedAt: now,
        notes: row.orderNotes
          ? `${row.orderNotes}\n${releaseNote}`
          : releaseNote,
      })
      .where(eq(orders.id, row.orderId));

    return { released: true, reason: "released" };
  };

  if ("transaction" in db && typeof db.transaction === "function") {
    return db.transaction((tx) => execute(tx));
  }

  return execute(db);
}
