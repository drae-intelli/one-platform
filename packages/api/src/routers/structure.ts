import { db } from "@one-platform/db";
import { and, desc, eq, ne } from "@one-platform/db/drizzle";
import {
  cohort,
  deliveryPod,
  domain,
  organization,
  project,
} from "@one-platform/db/schema/structure";
import type { PaginationInput } from "@one-platform/shared";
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
// Domain sub-router
// ---------------------------------------------------------------------------

const domainRouter = router({
  list: protectedProcedure
    .input(z.object({ includeArchived: z.boolean().optional() }))
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const conditions = input.includeArchived
        ? undefined
        : eq(domain.status, "active");

      const rows = await db
        .select({
          id: domain.id,
          name: domain.name,
          status: domain.status,
        })
        .from(domain)
        .where(conditions);

      return { domains: rows };
    }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1) }))
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const rows = await db
        .insert(domain)
        .values({ name: input.name })
        .returning({ id: domain.id });

      const row = rows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create domain",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "domain.created",
        entityType: "domain",
        entityId: row.id,
        newValue: { name: input.name },
      });

      return { domainId: row.id };
    }),

  archive: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "admin",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: domain.id, status: domain.status })
        .from(domain)
        .where(eq(domain.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Domain not found",
        });
      }

      await db
        .update(domain)
        .set({ status: "archived", archivedAt: new Date() })
        .where(eq(domain.id, input.id));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "domain.archived",
        entityType: "domain",
        entityId: input.id,
        oldValue: { status: existing.status },
        newValue: { status: "archived" },
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Organization sub-router
// ---------------------------------------------------------------------------

const organizationRouter = router({
  list: protectedProcedure
    .input(z.object({ includeArchived: z.boolean().optional() }))
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const conditions = input.includeArchived
        ? undefined
        : eq(organization.status, "active");

      const rows = await db
        .select({
          id: organization.id,
          name: organization.name,
          type: organization.type,
          status: organization.status,
        })
        .from(organization)
        .where(conditions);

      return { organizations: rows };
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1),
        type: z.enum(["internal", "client", "partner"]),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const rows = await db
        .insert(organization)
        .values({ name: input.name, type: input.type })
        .returning({ id: organization.id });

      const row = rows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create organization",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "organization.created",
        entityType: "organization",
        entityId: row.id,
        newValue: { name: input.name, type: input.type },
      });

      return { organizationId: row.id };
    }),
});

// ---------------------------------------------------------------------------
// Project sub-router
// ---------------------------------------------------------------------------

type ProjectListInput = {
  organizationId?: string;
  domainId?: string;
  status?: "planned" | "active" | "paused" | "completed" | "archived";
} & PaginationInput;

type ProjectCreateInput = {
  organizationId: string;
  domainId: string;
  name: string;
  status?: "planned" | "active";
  startDate?: string | null;
  endDate?: string | null;
  description?: string | null;
  externalRef?: string | null;
};

type ProjectUpdateInput = {
  id: string;
  patch: {
    name?: string;
    status?: "planned" | "active" | "paused" | "completed" | "archived";
    startDate?: string | null;
    endDate?: string | null;
    description?: string | null;
    externalRef?: string | null;
  };
};

const projectRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          organizationId: z.string().uuid().optional(),
          domainId: z.string().uuid().optional(),
          status: z
            .enum(["planned", "active", "paused", "completed", "archived"])
            .optional(),
        })
        .merge(paginationInput)
    )
    .use(
      withAuthorization<ProjectListInput>({
        functionalArea: "governance.structure",
        requiredLevel: "view",
        resolveContext: ({ input }) => ({
          organizationId: input.organizationId,
          domainId: input.domainId,
        }),
      })
    )
    .query(async ({ input }) => {
      const filters = [];
      if (input.organizationId) {
        filters.push(eq(project.organizationId, input.organizationId));
      }
      if (input.domainId) {
        filters.push(eq(project.domainId, input.domainId));
      }
      if (input.status) {
        filters.push(eq(project.status, input.status));
      } else {
        filters.push(ne(project.status, "archived"));
      }

      const rows = await db
        .select({
          id: project.id,
          name: project.name,
          status: project.status,
          organizationId: project.organizationId,
          domainId: project.domainId,
          startDate: project.startDate,
          endDate: project.endDate,
          externalRef: project.externalRef,
          createdAt: project.createdAt,
        })
        .from(project)
        .where(filters.length > 0 ? and(...filters) : undefined)
        .orderBy(desc(project.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items[items.length - 1];
      const nextCursor = hasMore && lastItem ? lastItem.id : undefined;

      return { items, nextCursor };
    }),

  create: protectedProcedure
    .input(
      z.object({
        organizationId: z.string().uuid(),
        domainId: z.string().uuid(),
        name: z.string().min(1),
        status: z.enum(["planned", "active"]).optional(),
        startDate: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
        externalRef: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<ProjectCreateInput>({
        functionalArea: "governance.structure",
        requiredLevel: "create",
        resolveContext: ({ input }) => ({
          organizationId: input.organizationId,
          domainId: input.domainId,
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const rows = await db
        .insert(project)
        .values({
          organizationId: input.organizationId,
          domainId: input.domainId,
          name: input.name,
          status: input.status ?? "planned",
          startDate: input.startDate ?? undefined,
          endDate: input.endDate ?? undefined,
          description: input.description ?? undefined,
          externalRef: input.externalRef ?? undefined,
        })
        .returning({ id: project.id });

      const row = rows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create project",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "project.created",
        entityType: "project",
        entityId: row.id,
        newValue: input,
      });

      return { projectId: row.id };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        patch: z.object({
          name: z.string().min(1).optional(),
          status: z
            .enum(["planned", "active", "paused", "completed", "archived"])
            .optional(),
          startDate: z.string().nullable().optional(),
          endDate: z.string().nullable().optional(),
          description: z.string().nullable().optional(),
          externalRef: z.string().nullable().optional(),
        }),
      })
    )
    .use(
      withAuthorization<ProjectUpdateInput>({
        functionalArea: "governance.structure",
        requiredLevel: "edit",
        resolveContext: async ({ input }) => {
          const lookupRows = await db
            .select({
              organizationId: project.organizationId,
              domainId: project.domainId,
            })
            .from(project)
            .where(eq(project.id, input.id));

          const row = lookupRows[0];
          if (!row) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Project not found",
            });
          }
          return {
            projectId: input.id,
            organizationId: row.organizationId,
            domainId: row.domainId,
          };
        },
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select()
        .from(project)
        .where(eq(project.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Project not found",
        });
      }

      const patch: Record<string, unknown> = {};
      if (input.patch.name !== undefined) {
        patch.name = input.patch.name;
      }
      if (input.patch.status !== undefined) {
        patch.status = input.patch.status;
      }
      if (input.patch.startDate !== undefined) {
        patch.startDate = input.patch.startDate;
      }
      if (input.patch.endDate !== undefined) {
        patch.endDate = input.patch.endDate;
      }
      if (input.patch.description !== undefined) {
        patch.description = input.patch.description;
      }
      if (input.patch.externalRef !== undefined) {
        patch.externalRef = input.patch.externalRef;
      }

      if (Object.keys(patch).length > 0) {
        await db.update(project).set(patch).where(eq(project.id, input.id));
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "project.updated",
        entityType: "project",
        entityId: input.id,
        oldValue: existing,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Pod sub-router
// ---------------------------------------------------------------------------

type PodListInput = {
  projectId: string;
  includeArchived?: boolean;
};

type PodCreateInput = {
  projectId: string;
  name: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
};

type PodUpdateInput = {
  id: string;
  patch: {
    name?: string;
    status?: "active" | "inactive" | "archived";
    effectiveFrom?: string;
    effectiveTo?: string | null;
  };
};

const podRouter = router({
  listByProject: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        includeArchived: z.boolean().optional(),
      })
    )
    .use(
      withAuthorization<PodListInput>({
        functionalArea: "governance.structure",
        requiredLevel: "view",
        resolveContext: async ({ input }) => {
          const rows = await db
            .select({
              organizationId: project.organizationId,
              domainId: project.domainId,
            })
            .from(project)
            .where(eq(project.id, input.projectId));
          const row = rows[0];
          return {
            projectId: input.projectId,
            organizationId: row?.organizationId,
            domainId: row?.domainId,
          };
        },
      })
    )
    .query(async ({ input }) => {
      const filters = [eq(deliveryPod.projectId, input.projectId)];
      if (!input.includeArchived) {
        filters.push(ne(deliveryPod.status, "archived"));
      }

      const rows = await db
        .select({
          id: deliveryPod.id,
          projectId: deliveryPod.projectId,
          name: deliveryPod.name,
          status: deliveryPod.status,
        })
        .from(deliveryPod)
        .where(and(...filters));

      return { pods: rows };
    }),

  create: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        name: z.string().min(1),
        effectiveFrom: z.string(),
        effectiveTo: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<PodCreateInput>({
        functionalArea: "governance.structure",
        requiredLevel: "create",
        resolveContext: async ({ input }) => {
          const rows = await db
            .select({
              organizationId: project.organizationId,
              domainId: project.domainId,
            })
            .from(project)
            .where(eq(project.id, input.projectId));

          const row = rows[0];
          if (!row) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Project not found",
            });
          }
          return {
            projectId: input.projectId,
            organizationId: row.organizationId,
            domainId: row.domainId,
          };
        },
      })
    )
    .mutation(async ({ ctx, input }) => {
      const insertedRows = await db
        .insert(deliveryPod)
        .values({
          projectId: input.projectId,
          name: input.name,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? undefined,
        })
        .returning({ id: deliveryPod.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create delivery pod",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "delivery_pod.created",
        entityType: "delivery_pod",
        entityId: row.id,
        newValue: input,
      });

      return { deliveryPodId: row.id };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        patch: z.object({
          name: z.string().min(1).optional(),
          status: z.enum(["active", "inactive", "archived"]).optional(),
          effectiveFrom: z.string().optional(),
          effectiveTo: z.string().nullable().optional(),
        }),
      })
    )
    .use(
      withAuthorization<PodUpdateInput>({
        functionalArea: "governance.structure",
        requiredLevel: "edit",
        resolveContext: async ({ input }) => {
          const podRows = await db
            .select({ projectId: deliveryPod.projectId })
            .from(deliveryPod)
            .where(eq(deliveryPod.id, input.id));

          const pod = podRows[0];
          if (!pod) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Delivery pod not found",
            });
          }

          const projRows = await db
            .select({
              organizationId: project.organizationId,
              domainId: project.domainId,
            })
            .from(project)
            .where(eq(project.id, pod.projectId));

          const proj = projRows[0];
          return {
            deliveryPodId: input.id,
            projectId: pod.projectId,
            organizationId: proj?.organizationId,
            domainId: proj?.domainId,
          };
        },
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select()
        .from(deliveryPod)
        .where(eq(deliveryPod.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Delivery pod not found",
        });
      }

      const patch: Record<string, unknown> = {};
      if (input.patch.name !== undefined) {
        patch.name = input.patch.name;
      }
      if (input.patch.status !== undefined) {
        patch.status = input.patch.status;
      }
      if (input.patch.effectiveFrom !== undefined) {
        patch.effectiveFrom = input.patch.effectiveFrom;
      }
      if (input.patch.effectiveTo !== undefined) {
        patch.effectiveTo = input.patch.effectiveTo;
      }

      if (input.patch.status === "archived") {
        patch.archivedAt = new Date();
      }

      if (Object.keys(patch).length > 0) {
        await db
          .update(deliveryPod)
          .set(patch)
          .where(eq(deliveryPod.id, input.id));
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "delivery_pod.updated",
        entityType: "delivery_pod",
        entityId: input.id,
        oldValue: existing,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Cohort sub-router
// ---------------------------------------------------------------------------

type CohortUpdateInput = {
  id: string;
  patch: {
    name?: string;
    status?: "active" | "archived";
    startDate?: string | null;
    endDate?: string | null;
  };
};

const cohortRouter = router({
  list: protectedProcedure
    .input(z.object({ includeArchived: z.boolean().optional() }))
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const conditions = input.includeArchived
        ? undefined
        : eq(cohort.status, "active");

      const rows = await db
        .select({
          id: cohort.id,
          name: cohort.name,
          status: cohort.status,
          startDate: cohort.startDate,
          endDate: cohort.endDate,
        })
        .from(cohort)
        .where(conditions);

      return { cohorts: rows };
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1),
        startDate: z.string().nullable().optional(),
        endDate: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "governance.structure",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const insertedRows = await db
        .insert(cohort)
        .values({
          name: input.name,
          startDate: input.startDate ?? undefined,
          endDate: input.endDate ?? undefined,
        })
        .returning({ id: cohort.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create cohort",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "cohort.created",
        entityType: "cohort",
        entityId: row.id,
        newValue: input,
      });

      return { cohortId: row.id };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        patch: z.object({
          name: z.string().min(1).optional(),
          status: z.enum(["active", "archived"]).optional(),
          startDate: z.string().nullable().optional(),
          endDate: z.string().nullable().optional(),
        }),
      })
    )
    .use(
      withAuthorization<CohortUpdateInput>({
        functionalArea: "governance.structure",
        requiredLevel: "edit",
        resolveContext: ({ input }) => ({ cohortId: input.id }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select()
        .from(cohort)
        .where(eq(cohort.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Cohort not found",
        });
      }

      const patch: Record<string, unknown> = {};
      if (input.patch.name !== undefined) {
        patch.name = input.patch.name;
      }
      if (input.patch.status !== undefined) {
        patch.status = input.patch.status;
      }
      if (input.patch.startDate !== undefined) {
        patch.startDate = input.patch.startDate;
      }
      if (input.patch.endDate !== undefined) {
        patch.endDate = input.patch.endDate;
      }

      if (input.patch.status === "archived") {
        patch.archivedAt = new Date();
      }

      if (Object.keys(patch).length > 0) {
        await db.update(cohort).set(patch).where(eq(cohort.id, input.id));
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "cohort.updated",
        entityType: "cohort",
        entityId: input.id,
        oldValue: existing,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Combined structure router
// ---------------------------------------------------------------------------

export const structureRouter = router({
  domain: domainRouter,
  organization: organizationRouter,
  project: projectRouter,
  pod: podRouter,
  cohort: cohortRouter,
});
