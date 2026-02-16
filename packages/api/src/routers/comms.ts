import { db } from "@one-platform/db";
import { and, desc, eq, lte } from "@one-platform/db/drizzle";
import {
  announcement,
  announcementTarget,
  notificationTemplate,
} from "@one-platform/db/schema/communications";
import type { AnnouncementStatus } from "@one-platform/shared";
import {
  isValidAnnouncementTransition,
  paginationInput,
} from "@one-platform/shared";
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

interface AnnouncementIdInput {
  id: string;
}

interface TemplateUpsertInput {
  id?: string;
  eventType: string;
  subjectTemplate: string;
  bodyTemplate: string;
  isEnabled: boolean;
}

// ---------------------------------------------------------------------------
// Announcements sub-router (4 endpoints)
// ---------------------------------------------------------------------------

const announcementsRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          status: z.enum(["draft", "published", "archived"]).optional(),
        })
        .merge(paginationInput)
    )
    .use(
      withAuthorization({
        functionalArea: "comms.announcements",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      // biome-ignore lint/suspicious/noEvolvingTypes: filter accumulator pattern
      const filters = [];
      if (input.status) {
        filters.push(eq(announcement.status, input.status));
      }
      if (input.cursor) {
        filters.push(lte(announcement.createdAt, new Date(input.cursor)));
      }

      const rows = await db
        .select({
          id: announcement.id,
          title: announcement.title,
          priority: announcement.priority,
          status: announcement.status,
          publishedAt: announcement.publishedAt,
          expiresAt: announcement.expiresAt,
          createdAt: announcement.createdAt,
        })
        .from(announcement)
        .where(filters.length > 0 ? and(...filters) : undefined)
        .orderBy(desc(announcement.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items.at(-1);
      const nextCursor =
        hasMore && lastItem ? lastItem.createdAt.toISOString() : undefined;

      return { items, nextCursor };
    }),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().min(1),
        body: z.string().min(1),
        priority: z.enum(["normal", "high", "critical"]).optional(),
        targets: z.array(
          z.object({
            targetType: z.enum([
              "organization",
              "domain",
              "project",
              "delivery_pod",
              "cohort",
            ]),
            targetId: z.string(),
          })
        ),
        expiresAt: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "comms.announcements",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const insertedRows = await db
        .insert(announcement)
        .values({
          authorUserId: ctx.session.user.id,
          title: input.title,
          body: input.body,
          priority: input.priority ?? "normal",
          status: "draft",
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        })
        .returning({ id: announcement.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create announcement",
        });
      }

      // Insert targets
      if (input.targets.length > 0) {
        await db.insert(announcementTarget).values(
          input.targets.map((t) => ({
            announcementId: row.id,
            targetType: t.targetType,
            targetId: t.targetId,
          }))
        );
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "announcement.created",
        entityType: "announcement",
        entityId: row.id,
        newValue: input,
      });

      return { announcementId: row.id };
    }),

  publish: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .use(
      withAuthorization<AnnouncementIdInput>({
        functionalArea: "comms.announcements",
        requiredLevel: "edit",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: announcement.id, status: announcement.status })
        .from(announcement)
        .where(eq(announcement.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Announcement not found",
        });
      }
      if (existing.status !== "draft") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only draft announcements can be published",
        });
      }

      const now = new Date();
      await db
        .update(announcement)
        .set({ status: "published", publishedAt: now })
        .where(eq(announcement.id, input.id));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "announcement.published",
        entityType: "announcement",
        entityId: input.id,
        newValue: { publishedAt: now.toISOString() },
      });

      return { ok: true as const, publishedAt: now.toISOString() };
    }),

  archive: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .use(
      withAuthorization<AnnouncementIdInput>({
        functionalArea: "comms.announcements",
        requiredLevel: "admin",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: announcement.id, status: announcement.status })
        .from(announcement)
        .where(eq(announcement.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Announcement not found",
        });
      }

      const currentStatus = existing.status as AnnouncementStatus;
      if (!isValidAnnouncementTransition(currentStatus, "archived")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Cannot archive announcement with status '${currentStatus}'`,
        });
      }

      const now = new Date();
      await db
        .update(announcement)
        .set({ status: "archived", archivedAt: now })
        .where(eq(announcement.id, input.id));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "announcement.archived",
        entityType: "announcement",
        entityId: input.id,
        newValue: { archivedAt: now.toISOString() },
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Templates sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const templatesRouter = router({
  list: protectedProcedure
    .input(z.object({}))
    .use(
      withAuthorization({
        functionalArea: "comms.notifications",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async () => {
      const templates = await db
        .select({
          id: notificationTemplate.id,
          eventType: notificationTemplate.eventType,
          isEnabled: notificationTemplate.isEnabled,
        })
        .from(notificationTemplate);

      return { templates };
    }),

  upsert: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        eventType: z.string().min(1),
        subjectTemplate: z.string().min(1),
        bodyTemplate: z.string().min(1),
        isEnabled: z.boolean(),
      })
    )
    .use(
      withAuthorization<TemplateUpsertInput>({
        functionalArea: "comms.notifications",
        requiredLevel: "admin",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let templateId: string;

      if (input.id) {
        const existingRows = await db
          .select({ id: notificationTemplate.id })
          .from(notificationTemplate)
          .where(eq(notificationTemplate.id, input.id));

        const existing = existingRows[0];
        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Notification template not found",
          });
        }

        await db
          .update(notificationTemplate)
          .set({
            eventType: input.eventType,
            subjectTemplate: input.subjectTemplate,
            bodyTemplate: input.bodyTemplate,
            isEnabled: input.isEnabled,
          })
          .where(eq(notificationTemplate.id, input.id));

        templateId = input.id;
      } else {
        const insertedRows = await db
          .insert(notificationTemplate)
          .values({
            eventType: input.eventType,
            subjectTemplate: input.subjectTemplate,
            bodyTemplate: input.bodyTemplate,
            isEnabled: input.isEnabled,
          })
          .returning({ id: notificationTemplate.id });

        const row = insertedRows[0];
        if (!row) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create notification template",
          });
        }
        templateId = row.id;
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "notification_template.updated",
        entityType: "notification_template",
        entityId: templateId,
        newValue: input,
      });

      return { templateId };
    }),
});

// ---------------------------------------------------------------------------
// Combined comms router
// ---------------------------------------------------------------------------

export const commsRouter = router({
  announcements: announcementsRouter,
  templates: templatesRouter,
});
