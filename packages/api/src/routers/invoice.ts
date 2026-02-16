import { db } from "@one-platform/db";
import { and, desc, eq, lte } from "@one-platform/db/drizzle";
import { invoice, invoiceApproval } from "@one-platform/db/schema/invoicing";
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

interface InvoiceIdInput {
  id: string;
}

interface ApprovalActInput {
  invoiceId: string;
  action: string;
  comment?: string | null;
}

// ---------------------------------------------------------------------------
// Top-level invoice endpoints (4 endpoints)
// ---------------------------------------------------------------------------

const listMine = protectedProcedure
  .input(
    z
      .object({
        status: z
          .enum(["draft", "submitted", "approved", "rejected"])
          .optional(),
      })
      .merge(paginationInput)
  )
  .use(
    withAuthorization({
      functionalArea: "invoice.submission",
      requiredLevel: "view",
      resolveContext: ({ ctx }) => ({
        selfUserId: ctx.session.user.id,
      }),
    })
  )
  .query(async ({ ctx, input }) => {
    const filters = [eq(invoice.userId, ctx.session.user.id)];
    if (input.status) {
      filters.push(eq(invoice.status, input.status));
    }
    if (input.cursor) {
      filters.push(lte(invoice.createdAt, new Date(input.cursor)));
    }

    const rows = await db
      .select({
        id: invoice.id,
        status: invoice.status,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        units: invoice.units,
        projectId: invoice.projectId,
        organizationId: invoice.organizationId,
        createdAt: invoice.createdAt,
      })
      .from(invoice)
      .where(and(...filters))
      .orderBy(desc(invoice.createdAt))
      .limit(input.limit + 1);

    const hasMore = rows.length > input.limit;
    const items = hasMore ? rows.slice(0, input.limit) : rows;
    const lastItem = items.at(-1);
    const nextCursor =
      hasMore && lastItem ? lastItem.createdAt.toISOString() : undefined;

    return { items, nextCursor };
  });

const create = protectedProcedure
  .input(
    z.object({
      organizationId: z.string(),
      projectId: z.string(),
      deliveryPodId: z.string().nullable().optional(),
      periodStart: z.string(),
      periodEnd: z.string(),
      units: z.number(),
      unitType: z.string().min(1),
      notes: z.string().nullable().optional(),
      attachmentUrls: z.array(z.string()).nullable().optional(),
    })
  )
  .use(
    withAuthorization({
      functionalArea: "invoice.submission",
      requiredLevel: "create",
      resolveContext: ({ ctx }) => ({
        selfUserId: ctx.session.user.id,
      }),
    })
  )
  .mutation(async ({ ctx, input }) => {
    const insertedRows = await db
      .insert(invoice)
      .values({
        userId: ctx.session.user.id,
        organizationId: input.organizationId,
        projectId: input.projectId,
        deliveryPodId: input.deliveryPodId ?? undefined,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        units: input.units.toString(),
        unitType: input.unitType,
        notes: input.notes ?? undefined,
        attachmentUrls: input.attachmentUrls ?? undefined,
        status: "draft",
      })
      .returning({ id: invoice.id });

    const row = insertedRows[0];
    if (!row) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create invoice",
      });
    }

    await writeAuditLog({
      actorUserId: ctx.session.user.id,
      action: "invoice.created",
      entityType: "invoice",
      entityId: row.id,
      newValue: input,
    });

    return { invoiceId: row.id, status: "draft" as const };
  });

const updateDraft = protectedProcedure
  .input(
    z.object({
      id: z.string().uuid(),
      patch: z.object({
        units: z.number().optional(),
        unitType: z.string().min(1).optional(),
        notes: z.string().nullable().optional(),
        attachmentUrls: z.array(z.string()).nullable().optional(),
        periodStart: z.string().optional(),
        periodEnd: z.string().optional(),
      }),
    })
  )
  .use(
    withAuthorization<InvoiceIdInput>({
      functionalArea: "invoice.submission",
      requiredLevel: "edit",
      resolveContext: () => ({}),
    })
  )
  .mutation(async ({ ctx, input }) => {
    const existingRows = await db
      .select({
        id: invoice.id,
        status: invoice.status,
        userId: invoice.userId,
      })
      .from(invoice)
      .where(eq(invoice.id, input.id));

    const existing = existingRows[0];
    if (!existing) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Invoice not found",
      });
    }
    if (existing.status !== "draft") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only draft invoices can be edited",
      });
    }

    const patch: Record<string, unknown> = {};
    if (input.patch.units !== undefined) {
      patch.units = input.patch.units.toString();
    }
    if (input.patch.unitType !== undefined) {
      patch.unitType = input.patch.unitType;
    }
    if (input.patch.notes !== undefined) {
      patch.notes = input.patch.notes;
    }
    if (input.patch.attachmentUrls !== undefined) {
      patch.attachmentUrls = input.patch.attachmentUrls;
    }
    if (input.patch.periodStart !== undefined) {
      patch.periodStart = input.patch.periodStart;
    }
    if (input.patch.periodEnd !== undefined) {
      patch.periodEnd = input.patch.periodEnd;
    }

    if (Object.keys(patch).length > 0) {
      await db.update(invoice).set(patch).where(eq(invoice.id, input.id));
    }

    await writeAuditLog({
      actorUserId: ctx.session.user.id,
      action: "invoice.updated",
      entityType: "invoice",
      entityId: input.id,
      newValue: input.patch,
    });

    return { ok: true as const };
  });

const submit = protectedProcedure
  .input(z.object({ id: z.string().uuid() }))
  .use(
    withAuthorization<InvoiceIdInput>({
      functionalArea: "invoice.submission",
      requiredLevel: "edit",
      resolveContext: () => ({}),
    })
  )
  .mutation(async ({ ctx, input }) => {
    const existingRows = await db
      .select({ id: invoice.id, status: invoice.status })
      .from(invoice)
      .where(eq(invoice.id, input.id));

    const existing = existingRows[0];
    if (!existing) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Invoice not found",
      });
    }
    if (existing.status !== "draft") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only draft invoices can be submitted",
      });
    }

    const now = new Date();
    await db
      .update(invoice)
      .set({ status: "submitted", submittedAt: now })
      .where(eq(invoice.id, input.id));

    await writeAuditLog({
      actorUserId: ctx.session.user.id,
      action: "invoice.submitted",
      entityType: "invoice",
      entityId: input.id,
      newValue: { submittedAt: now.toISOString() },
    });

    return { ok: true as const, submittedAt: now.toISOString() };
  });

// ---------------------------------------------------------------------------
// Approval sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const approvalRouter = router({
  queue: protectedProcedure
    .input(
      z
        .object({
          organizationId: z.string().optional(),
          projectId: z.string().optional(),
          status: z
            .enum(["draft", "submitted", "approved", "rejected"])
            .optional(),
        })
        .merge(paginationInput)
    )
    .use(
      withAuthorization({
        functionalArea: "invoice.approval",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      // biome-ignore lint/suspicious/noEvolvingTypes: filter accumulator pattern
      const filters = [];

      const effectiveStatus = input.status ?? "submitted";
      filters.push(eq(invoice.status, effectiveStatus));

      if (input.organizationId) {
        filters.push(eq(invoice.organizationId, input.organizationId));
      }
      if (input.projectId) {
        filters.push(eq(invoice.projectId, input.projectId));
      }
      if (input.cursor) {
        filters.push(lte(invoice.createdAt, new Date(input.cursor)));
      }

      const rows = await db
        .select({
          id: invoice.id,
          submitterUserId: invoice.userId,
          periodStart: invoice.periodStart,
          periodEnd: invoice.periodEnd,
          units: invoice.units,
          projectId: invoice.projectId,
          organizationId: invoice.organizationId,
          submittedAt: invoice.submittedAt,
          createdAt: invoice.createdAt,
        })
        .from(invoice)
        .where(filters.length > 0 ? and(...filters) : undefined)
        .orderBy(desc(invoice.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items.at(-1);
      const nextCursor =
        hasMore && lastItem ? lastItem.createdAt.toISOString() : undefined;

      return { items, nextCursor };
    }),

  act: protectedProcedure
    .input(
      z.object({
        invoiceId: z.string().uuid(),
        action: z.enum(["approved", "rejected"]),
        comment: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<ApprovalActInput>({
        functionalArea: "invoice.approval",
        requiredLevel: "approve",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({
          id: invoice.id,
          status: invoice.status,
          userId: invoice.userId,
        })
        .from(invoice)
        .where(eq(invoice.id, input.invoiceId));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Invoice not found",
        });
      }
      if (existing.status !== "submitted") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only submitted invoices can be approved or rejected",
        });
      }

      // Self-approval blocked
      if (existing.userId === ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Cannot approve or reject your own invoice",
        });
      }

      const now = new Date();

      // Create invoice_approval record
      await db.insert(invoiceApproval).values({
        invoiceId: input.invoiceId,
        approverUserId: ctx.session.user.id,
        action: input.action,
        comment: input.comment ?? undefined,
        actedAt: now,
      });

      // Update invoice status
      const newStatus = input.action;
      await db
        .update(invoice)
        .set({ status: newStatus })
        .where(eq(invoice.id, input.invoiceId));

      const auditAction =
        input.action === "approved" ? "invoice.approved" : "invoice.rejected";

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "invoice",
        entityId: input.invoiceId,
        newValue: {
          action: input.action,
          comment: input.comment,
          actedAt: now.toISOString(),
        },
      });

      return {
        ok: true as const,
        newStatus,
        actedAt: now.toISOString(),
      };
    }),
});

// ---------------------------------------------------------------------------
// Export sub-router (1 endpoint -- stub)
// ---------------------------------------------------------------------------

const exportRouter = router({
  pdf: protectedProcedure
    .input(z.object({ invoiceId: z.string().uuid() }))
    .use(
      withAuthorization({
        functionalArea: "invoice.reports",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(() => {
      throw new TRPCError({
        code: "METHOD_NOT_SUPPORTED",
        message: "PDF export is not yet implemented",
      });
    }),
});

// ---------------------------------------------------------------------------
// Combined invoice router
// ---------------------------------------------------------------------------

export const invoiceRouter = router({
  listMine,
  create,
  updateDraft,
  submit,
  approval: approvalRouter,
  export: exportRouter,
});
