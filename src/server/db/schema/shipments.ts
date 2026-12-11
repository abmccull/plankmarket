import {
  check,
  integer,
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  index,
  pgEnum,
  jsonb,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";

// Tracking event interface for jsonb column
export interface TrackingEvent {
  timestamp: string;
  status: string;
  location: string;
  description: string;
}

// Shipment status enum
export const shipmentStatusEnum = pgEnum("shipment_status", [
  "pending",
  "dispatched",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "exception",
  "cancelled",
]);

// Shipments table for Priority1 LTL freight shipments
export const shipments = pgTable(
  "shipments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "restrict" }),
    quoteId: varchar("quote_id", { length: 255 }),

    // Priority1 IDs
    priority1ShipmentId: varchar("priority1_shipment_id", { length: 255 }),
    proNumber: varchar("pro_number", { length: 255 }),
    bolNumber: varchar("bol_number", { length: 255 }),

    // Carrier info
    carrierName: varchar("carrier_name", { length: 255 }),
    carrierScac: varchar("carrier_scac", { length: 10 }),

    // Status
    status: shipmentStatusEnum("status").notNull().default("pending"),
    // Defaults true so legacy rows cannot be treated as live-provider payout
    // evidence until a current Priority1 response proves otherwise.
    isDryRun: boolean("is_dry_run").notNull().default(true),

    // Document URLs
    bolUrl: text("bol_url"),
    labelUrl: text("label_url"),
    deliveryReceiptUrl: text("delivery_receipt_url"),

    // Tracking events
    trackingEvents: jsonb("tracking_events")
      .$type<TrackingEvent[]>()
      .default([]),

    // Error tracking
    lastError: text("last_error"),
    cancellationRequestedAt: timestamp("cancellation_requested_at", {
      withTimezone: true,
    }),
    cancellationClaimToken: varchar("cancellation_claim_token", {
      length: 64,
    }),
    cancellationClaimedAt: timestamp("cancellation_claimed_at", {
      withTimezone: true,
    }),
    cancellationAttemptCount: integer("cancellation_attempt_count")
      .default(0)
      .notNull(),
    cancellationNextRetryAt: timestamp("cancellation_next_retry_at", {
      withTimezone: true,
    }),
    cancellationTerminalError: text("cancellation_terminal_error"),

    // Timestamps
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    dispatchAttemptedAt: timestamp("dispatch_attempted_at", {
      withTimezone: true,
    }),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    pickupDate: timestamp("pickup_date", { withTimezone: true }),
  },
  (table) => [
    index("shipments_order_id_idx").on(table.orderId),
    index("shipments_status_idx").on(table.status),
    index("shipments_priority1_shipment_id_idx").on(table.priority1ShipmentId),
    index("shipments_pro_number_idx").on(table.proNumber),
    index("shipments_status_updated_id_idx").on(
      table.status,
      table.updatedAt,
      table.id,
    ),
    index("shipments_cancellation_requested_idx")
      .on(table.cancellationRequestedAt, table.id)
      .where(sql`${table.cancellationRequestedAt} is not null and ${table.status} <> 'cancelled'`),
    check(
      "shipments_cancellation_claim_consistency_check",
      sql`(${table.cancellationClaimToken} is null) = (${table.cancellationClaimedAt} is null)`,
    ),
  ]
);

// Export types
export type Shipment = typeof shipments.$inferSelect;
export type NewShipment = typeof shipments.$inferInsert;
