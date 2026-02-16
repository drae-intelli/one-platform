import { db } from "@one-platform/db";
import { and, desc, eq, lte } from "@one-platform/db/drizzle";
import { dashboardView, reportExport } from "@one-platform/db/schema/analytics";
import { paginationInput } from "@one-platform/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  protectedProcedure,
  router,
  withAuthorization,
  writeAuditLog,
} from "../index";

// ---------------------------------------------------------------------------
// Input types for withAuthorization generics
// ---------------------------------------------------------------------------

interface ViewSaveInput {
  id?: string;
  name: string;
  viewType: string;
  filters: unknown;
}

// ---------------------------------------------------------------------------
// Views sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const viewsRouter = router({
  listMine: protectedProcedure
    .input(z.object({ viewType: z.string().optional() }))
    .use(
      withAuthorization({
        functionalArea: "analytics.dashboard_views",
        requiredLevel: "view",
        resolveContext: ({ ctx }) => ({
          selfUserId: ctx.session.user.id,
        }),
      })
    )
    .query(async ({ ctx, input }) => {
      const filters = [eq(dashboardView.userId, ctx.session.user.id)];
      if (input.viewType) {
        filters.push(eq(dashboardView.viewType, input.viewType));
      }

      const views = await db
        .select({
          id: dashboardView.id,
          name: dashboardView.name,
          viewType: dashboardView.viewType,
          filters: dashboardView.filters,
        })
        .from(dashboardView)
        .where(and(...filters));

      return { views };
    }),

  save: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        name: z.string().min(1),
        viewType: z.string().min(1),
        filters: z.unknown(),
      })
    )
    .use(
      withAuthorization<ViewSaveInput>({
        functionalArea: "analytics.dashboard_views",
        requiredLevel: "edit",
        resolveContext: ({ ctx }) => ({
          selfUserId: ctx.session.user.id,
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let viewId: string;
      let auditAction: string;

      if (input.id) {
        // Update existing view -- validate ownership
        const existingRows = await db
          .select({
            id: dashboardView.id,
            userId: dashboardView.userId,
          })
          .from(dashboardView)
          .where(eq(dashboardView.id, input.id));

        const existing = existingRows[0];
        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Dashboard view not found",
          });
        }
        if (existing.userId !== ctx.session.user.id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Cannot modify another user's dashboard view",
          });
        }

        await db
          .update(dashboardView)
          .set({
            name: input.name,
            viewType: input.viewType,
            filters: input.filters,
          })
          .where(eq(dashboardView.id, input.id));

        viewId = input.id;
        auditAction = "dashboard_view.updated";
      } else {
        // Create new view
        const insertedRows = await db
          .insert(dashboardView)
          .values({
            userId: ctx.session.user.id,
            name: input.name,
            viewType: input.viewType,
            filters: input.filters,
          })
          .returning({ id: dashboardView.id });

        const row = insertedRows[0];
        if (!row) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create dashboard view",
          });
        }

        viewId = row.id;
        auditAction = "dashboard_view.created";
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "dashboard_view",
        entityId: viewId,
        newValue: input,
      });

      return { viewId };
    }),
});

// ---------------------------------------------------------------------------
// Exports sub-router (1 endpoint)
// ---------------------------------------------------------------------------

const exportsRouter = router({
  listMine: protectedProcedure
    .input(paginationInput)
    .use(
      withAuthorization({
        functionalArea: "analytics.exports",
        requiredLevel: "view",
        resolveContext: ({ ctx }) => ({
          selfUserId: ctx.session.user.id,
        }),
      })
    )
    .query(async ({ ctx, input }) => {
      const filters = [eq(reportExport.generatedByUserId, ctx.session.user.id)];
      if (input.cursor) {
        filters.push(lte(reportExport.createdAt, new Date(input.cursor)));
      }

      const rows = await db
        .select({
          id: reportExport.id,
          exportType: reportExport.exportType,
          generatedAt: reportExport.generatedAt,
          fileRef: reportExport.fileRef,
          createdAt: reportExport.createdAt,
        })
        .from(reportExport)
        .where(and(...filters))
        .orderBy(desc(reportExport.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items.at(-1);
      const nextCursor =
        hasMore && lastItem ? lastItem.createdAt.toISOString() : undefined;

      return { items, nextCursor };
    }),
});

// ---------------------------------------------------------------------------
// Combined analytics router
// ---------------------------------------------------------------------------

export const analyticsRouter = router({
  views: viewsRouter,
  exports: exportsRouter,
});
