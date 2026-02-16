import { db } from "@one-platform/db";
import { and, desc, eq, lte } from "@one-platform/db/drizzle";
import { notification } from "@one-platform/db/schema/communications";
import { paginationInput } from "@one-platform/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { protectedProcedure, router } from "../index";

// ---------------------------------------------------------------------------
// Notifications router (2 endpoints)
// ---------------------------------------------------------------------------

export const notificationsRouter = router({
  listMine: protectedProcedure
    .input(
      z
        .object({
          unreadOnly: z.boolean().optional(),
        })
        .merge(paginationInput)
    )
    .query(async ({ ctx, input }) => {
      const filters = [eq(notification.userId, ctx.session.user.id)];
      if (input.unreadOnly) {
        filters.push(eq(notification.isRead, false));
      }
      if (input.cursor) {
        filters.push(lte(notification.createdAt, new Date(input.cursor)));
      }

      const rows = await db
        .select({
          id: notification.id,
          message: notification.message,
          isRead: notification.isRead,
          createdAt: notification.createdAt,
          entityType: notification.entityType,
          entityId: notification.entityId,
        })
        .from(notification)
        .where(and(...filters))
        .orderBy(desc(notification.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items.at(-1);
      const nextCursor =
        hasMore && lastItem ? lastItem.createdAt.toISOString() : undefined;

      return { items, nextCursor };
    }),

  markRead: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({
          id: notification.id,
          userId: notification.userId,
        })
        .from(notification)
        .where(eq(notification.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Notification not found",
        });
      }
      if (existing.userId !== ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Cannot mark another user's notification as read",
        });
      }

      await db
        .update(notification)
        .set({ isRead: true })
        .where(eq(notification.id, input.id));

      return { ok: true as const };
    }),
});
