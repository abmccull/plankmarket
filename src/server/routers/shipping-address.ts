import { createTRPCRouter, protectedProcedure } from "../trpc";
import {
  createShippingAddressSchema,
  updateShippingAddressSchema,
} from "@/lib/validators/shipping-address";
import {
  addRetentionDays,
  SHIPPING_ADDRESS_RETENTION_DAYS,
} from "@/lib/privacy-retention";
import { shippingAddresses } from "../db/schema";
import { eq, and, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

export const shippingAddressRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.query.shippingAddresses.findMany({
      where: eq(shippingAddresses.userId, ctx.user.id),
      orderBy: (sa, { desc }) => [desc(sa.isDefault), desc(sa.createdAt)],
    });
  }),

  create: protectedProcedure
    .input(createShippingAddressSchema)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();

      return ctx.db.transaction(async (tx) => {
        if (input.isDefault) {
          if (typeof tx.execute === "function") {
            await tx.execute(
              sql`select pg_advisory_xact_lock(hashtext(${`shipping-address:${ctx.user.id}`}))`,
            );
          }
          await tx
            .update(shippingAddresses)
            .set({ isDefault: false, updatedAt: now })
            .where(
              and(
                eq(shippingAddresses.userId, ctx.user.id),
                eq(shippingAddresses.isDefault, true),
              ),
            );
        }

        const [address] = await tx
          .insert(shippingAddresses)
          .values({
            userId: ctx.user.id,
            ...input,
            isDefault: input.isDefault ?? false,
            lastUsedAt: now,
            retentionPurgeAfter: addRetentionDays(
              now,
              SHIPPING_ADDRESS_RETENTION_DAYS,
            ),
          })
          .returning();

        return address;
      });
    }),

  update: protectedProcedure
    .input(updateShippingAddressSchema)
    .mutation(async ({ ctx, input }) => {
      const now = new Date();

      return ctx.db.transaction(async (tx) => {
        if (input.isDefault && typeof tx.execute === "function") {
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${`shipping-address:${ctx.user.id}`}))`,
          );
        }

        const [existing] = await tx
          .select({ id: shippingAddresses.id })
          .from(shippingAddresses)
          .where(
            and(
              eq(shippingAddresses.id, input.id),
              eq(shippingAddresses.userId, ctx.user.id),
            ),
          )
          .for("update");

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Address not found",
          });
        }

        // If setting as default, clear other defaults first
        if (input.isDefault) {
          await tx
            .update(shippingAddresses)
            .set({ isDefault: false, updatedAt: now })
            .where(
              and(
                eq(shippingAddresses.userId, ctx.user.id),
                eq(shippingAddresses.isDefault, true),
              ),
            );
        }

        const { id, ...updateFields } = input;
        const [updated] = await tx
          .update(shippingAddresses)
          .set({
            ...updateFields,
            lastUsedAt: now,
            retentionPurgeAfter: addRetentionDays(
              now,
              SHIPPING_ADDRESS_RETENTION_DAYS,
            ),
            updatedAt: now,
          })
          .where(
            and(
              eq(shippingAddresses.id, id),
              eq(shippingAddresses.userId, ctx.user.id),
            ),
          )
          .returning();

        return updated;
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.query.shippingAddresses.findFirst({
        where: and(
          eq(shippingAddresses.id, input.id),
          eq(shippingAddresses.userId, ctx.user.id),
        ),
      });

      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Address not found" });
      }

      await ctx.db
        .delete(shippingAddresses)
        .where(
          and(
            eq(shippingAddresses.id, input.id),
            eq(shippingAddresses.userId, ctx.user.id),
          ),
        );

      return { success: true };
    }),

  setDefault: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const now = new Date();

      return ctx.db.transaction(async (tx) => {
        if (typeof tx.execute === "function") {
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${`shipping-address:${ctx.user.id}`}))`,
          );
        }

        const [existing] = await tx
          .select({ id: shippingAddresses.id })
          .from(shippingAddresses)
          .where(
            and(
              eq(shippingAddresses.id, input.id),
              eq(shippingAddresses.userId, ctx.user.id),
            ),
          )
          .for("update");

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Address not found",
          });
        }

        // Clear all defaults, then set this one atomically
        await tx
          .update(shippingAddresses)
          .set({ isDefault: false, updatedAt: now })
          .where(
            and(
              eq(shippingAddresses.userId, ctx.user.id),
              eq(shippingAddresses.isDefault, true),
            ),
          );

        const [updated] = await tx
          .update(shippingAddresses)
          .set({
            isDefault: true,
            lastUsedAt: now,
            retentionPurgeAfter: addRetentionDays(
              now,
              SHIPPING_ADDRESS_RETENTION_DAYS,
            ),
            updatedAt: now,
          })
          .where(
            and(
              eq(shippingAddresses.id, input.id),
              eq(shippingAddresses.userId, ctx.user.id),
            ),
          )
          .returning();

        return updated;
      });
    }),
});
