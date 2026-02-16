import { db } from "@one-platform/db";
import { and, asc, eq, sql } from "@one-platform/db/drizzle";
import {
  learningAssignment,
  learningCompletion,
  learningContent,
  learningModule,
} from "@one-platform/db/schema/learning";
import type { LearningCompletionStatus } from "@one-platform/shared";
import { isValidCompletionTransition } from "@one-platform/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Context } from "../context";
import {
  protectedProcedure,
  router,
  withAuthorization,
  writeAuditLog,
} from "../index";
import type { ScopeContext } from "../services/authorize";

// ---------------------------------------------------------------------------
// Input types for withAuthorization generics
// ---------------------------------------------------------------------------

interface UserIdInput {
  userId: string;
}

interface ContentIdInput {
  id: string;
}

interface ModuleUpdateInput {
  id: string;
  patch: {
    title?: string;
    url?: string;
    sortOrder?: number;
    status?: "active" | "archived";
  };
}

interface CompletionMarkInput {
  userId: string;
  learningModuleId: string;
  status: "not_started" | "in_progress" | "completed";
  override?: { flag: boolean; reason?: string | null };
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function resolveSelfScope({
  ctx,
  input,
}: {
  ctx: Context & { session: NonNullable<Context["session"]> };
  input: UserIdInput;
}): ScopeContext {
  if (ctx.session.user.id === input.userId) {
    return { selfUserId: input.userId };
  }
  return {};
}

/** Handles the normal completion status transition (non-override path). */
function handleNormalCompletion(
  currentStatus: LearningCompletionStatus,
  nextStatus: LearningCompletionStatus
): { auditAction: string; completedAt: Date | null } {
  if (!isValidCompletionTransition(currentStatus, nextStatus)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invalid completion status transition from '${currentStatus}' to '${nextStatus}'`,
    });
  }

  const COMPLETION_AUDIT: Record<LearningCompletionStatus, string> = {
    not_started: "learning.completion.reset",
    in_progress: "learning.completion.started",
    completed: "learning.completion.completed",
  };

  return {
    auditAction: COMPLETION_AUDIT[nextStatus],
    completedAt: nextStatus === "completed" ? new Date() : null,
  };
}

/** Handles the override/reset path for completion. */
function handleOverrideCompletion(
  nextStatus: LearningCompletionStatus,
  override: { flag: boolean; reason?: string | null }
): { auditAction: string; completedAt: Date | null } {
  if (!override.reason) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Override reason is required",
    });
  }

  const auditAction =
    nextStatus === "not_started"
      ? "learning.completion.reset"
      : "learning.completion.overridden";

  return {
    auditAction,
    completedAt: nextStatus === "completed" ? new Date() : null,
  };
}

// ---------------------------------------------------------------------------
// Content sub-router (3 endpoints)
// ---------------------------------------------------------------------------

const contentRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        program: z
          .enum([
            "academy",
            "client_delivery",
            "internal_delivery",
            "ops_resources",
          ])
          .optional(),
        status: z.enum(["draft", "active", "archived"]).optional(),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "learning.content",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const filters = [];
      if (input.program) {
        filters.push(eq(learningContent.program, input.program));
      }
      if (input.status) {
        filters.push(eq(learningContent.status, input.status));
      }

      const contents = await db
        .select({
          id: learningContent.id,
          title: learningContent.title,
          program: learningContent.program,
          status: learningContent.status,
        })
        .from(learningContent)
        .where(filters.length > 0 ? and(...filters) : undefined);

      return { contents };
    }),

  get: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .use(
      withAuthorization<ContentIdInput>({
        functionalArea: "learning.content",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const contentRows = await db
        .select({
          id: learningContent.id,
          title: learningContent.title,
          description: learningContent.description,
          program: learningContent.program,
          status: learningContent.status,
        })
        .from(learningContent)
        .where(eq(learningContent.id, input.id));

      const content = contentRows[0];
      if (!content) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Learning content not found",
        });
      }

      const modules = await db
        .select({
          id: learningModule.id,
          title: learningModule.title,
          contentType: learningModule.contentType,
          url: learningModule.url,
          sortOrder: learningModule.sortOrder,
          status: learningModule.status,
        })
        .from(learningModule)
        .where(eq(learningModule.learningContentId, input.id))
        .orderBy(asc(learningModule.sortOrder));

      return { content, modules };
    }),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().min(1),
        description: z.string().nullable().optional(),
        program: z.enum([
          "academy",
          "client_delivery",
          "internal_delivery",
          "ops_resources",
        ]),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "learning.content",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const insertedRows = await db
        .insert(learningContent)
        .values({
          title: input.title,
          description: input.description ?? undefined,
          program: input.program,
          status: "draft",
        })
        .returning({ id: learningContent.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create learning content",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "learning.content.created",
        entityType: "learning_content",
        entityId: row.id,
        newValue: input,
      });

      return { contentId: row.id };
    }),
});

// ---------------------------------------------------------------------------
// Module sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const moduleRouter = router({
  create: protectedProcedure
    .input(
      z.object({
        learningContentId: z.string().uuid(),
        title: z.string().min(1),
        contentType: z.enum(["link", "document", "video"]),
        url: z.string().min(1),
        estimatedMinutes: z.number().int().nullable().optional(),
        sortOrder: z.number().int(),
        isRequiredDefault: z.boolean().optional(),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "learning.modules",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Verify content exists
      const contentRows = await db
        .select({ id: learningContent.id })
        .from(learningContent)
        .where(eq(learningContent.id, input.learningContentId));

      if (!contentRows[0]) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Learning content not found",
        });
      }

      const insertedRows = await db
        .insert(learningModule)
        .values({
          learningContentId: input.learningContentId,
          title: input.title,
          contentType: input.contentType,
          url: input.url,
          estimatedMinutes: input.estimatedMinutes ?? undefined,
          sortOrder: input.sortOrder,
          isRequiredDefault: input.isRequiredDefault ?? false,
        })
        .returning({ id: learningModule.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create learning module",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "learning.module.created",
        entityType: "learning_module",
        entityId: row.id,
        newValue: input,
      });

      return { moduleId: row.id };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        patch: z.object({
          title: z.string().min(1).optional(),
          url: z.string().min(1).optional(),
          sortOrder: z.number().int().optional(),
          status: z.enum(["active", "archived"]).optional(),
        }),
      })
    )
    .use(
      withAuthorization<ModuleUpdateInput>({
        functionalArea: "learning.modules",
        requiredLevel: "edit",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: learningModule.id, status: learningModule.status })
        .from(learningModule)
        .where(eq(learningModule.id, input.id));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Learning module not found",
        });
      }

      const patch: Record<string, unknown> = {};
      if (input.patch.title !== undefined) {
        patch.title = input.patch.title;
      }
      if (input.patch.url !== undefined) {
        patch.url = input.patch.url;
      }
      if (input.patch.sortOrder !== undefined) {
        patch.sortOrder = input.patch.sortOrder;
      }
      if (input.patch.status !== undefined) {
        patch.status = input.patch.status;
        if (input.patch.status === "archived") {
          patch.archivedAt = new Date();
        }
      }

      let auditAction = "learning.module.updated";
      if (input.patch.status === "archived") {
        auditAction = "learning.module.archived";
      }

      if (Object.keys(patch).length > 0) {
        await db
          .update(learningModule)
          .set(patch)
          .where(eq(learningModule.id, input.id));
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "learning_module",
        entityId: input.id,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Assignment sub-router (1 endpoint)
// ---------------------------------------------------------------------------

const assignmentRouter = router({
  create: protectedProcedure
    .input(
      z.object({
        targetType: z.enum(["user", "delivery_pod", "cohort", "project"]),
        targetId: z.string(),
        scopeType: z.enum(["content", "module"]),
        learningContentId: z.string().uuid().optional(),
        learningModuleId: z.string().uuid().optional(),
        isRequired: z.boolean(),
        effectiveFrom: z.string(),
        effectiveTo: z.string().nullable().optional(),
        dueDate: z.string().nullable().optional(),
        assignmentSource: z.string().min(1),
      })
    )
    .use(
      withAuthorization({
        functionalArea: "learning.assignments",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Validate scope type matches provided IDs
      if (input.scopeType === "content" && !input.learningContentId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "learningContentId is required when scopeType is 'content'",
        });
      }
      if (input.scopeType === "module" && !input.learningModuleId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "learningModuleId is required when scopeType is 'module'",
        });
      }

      const insertedRows = await db
        .insert(learningAssignment)
        .values({
          targetType: input.targetType,
          targetId: input.targetId,
          scopeType: input.scopeType,
          learningContentId: input.learningContentId ?? undefined,
          learningModuleId: input.learningModuleId ?? undefined,
          isRequired: input.isRequired,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? undefined,
          dueDate: input.dueDate ?? undefined,
          assignmentSource: input.assignmentSource,
        })
        .returning({ id: learningAssignment.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create learning assignment",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "learning.assignment.created",
        entityType: "learning_assignment",
        entityId: row.id,
        newValue: input,
      });

      return { assignmentId: row.id };
    }),
});

// ---------------------------------------------------------------------------
// Completion sub-router (1 endpoint)
// ---------------------------------------------------------------------------

const completionsRouter = router({
  mark: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        learningModuleId: z.string().uuid(),
        status: z.enum(["not_started", "in_progress", "completed"]),
        override: z
          .object({
            flag: z.boolean(),
            reason: z.string().nullable().optional(),
          })
          .optional(),
      })
    )
    .use(
      withAuthorization<CompletionMarkInput>({
        functionalArea: "learning.completions",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check for existing completion record
      const existingRows = await db
        .select({
          id: learningCompletion.id,
          status: learningCompletion.status,
        })
        .from(learningCompletion)
        .where(
          and(
            eq(learningCompletion.userId, input.userId),
            eq(learningCompletion.learningModuleId, input.learningModuleId)
          )
        );

      const existing = existingRows[0];
      const isOverride = input.override?.flag === true;

      let auditAction: string;
      let completedAt: Date | null;

      if (existing) {
        const currentStatus = existing.status as LearningCompletionStatus;

        if (isOverride) {
          const result = handleOverrideCompletion(
            input.status,
            input.override!
          );
          auditAction = result.auditAction;
          completedAt = result.completedAt;
        } else {
          const result = handleNormalCompletion(currentStatus, input.status);
          auditAction = result.auditAction;
          completedAt = result.completedAt;
        }

        const updateValues: Record<string, unknown> = {
          status: input.status,
          completedAt,
        };

        if (isOverride) {
          updateValues.overrideFlag = true;
          updateValues.overrideReason = input.override!.reason ?? null;
          updateValues.markedByUserId = ctx.session.user.id;
        }

        await db
          .update(learningCompletion)
          .set(updateValues)
          .where(eq(learningCompletion.id, existing.id));
      } else {
        // Create new completion record
        completedAt = input.status === "completed" ? new Date() : null;
        auditAction =
          input.status === "completed"
            ? "learning.completion.completed"
            : "learning.completion.started";

        await db.insert(learningCompletion).values({
          userId: input.userId,
          learningModuleId: input.learningModuleId,
          status: input.status,
          completedAt: completedAt ?? undefined,
          markedByUserId: isOverride ? ctx.session.user.id : undefined,
          overrideFlag: isOverride,
          overrideReason:
            isOverride && input.override?.reason
              ? input.override.reason
              : undefined,
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "learning_completion",
        entityId: `${input.userId}:${input.learningModuleId}`,
        newValue: input,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Progress query (1 endpoint)
// ---------------------------------------------------------------------------

const progressRouter = router({
  getByUser: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "learning.completions",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const modules = await db
        .select({
          learningModuleId: learningModule.id,
          title: learningModule.title,
          contentType: learningModule.contentType,
          status: sql<string>`coalesce(${learningCompletion.status}, 'not_started')`,
          completedAt: learningCompletion.completedAt,
        })
        .from(learningModule)
        .leftJoin(
          learningCompletion,
          and(
            eq(learningCompletion.learningModuleId, learningModule.id),
            eq(learningCompletion.userId, input.userId)
          )
        )
        .where(eq(learningModule.status, "active"))
        .orderBy(asc(learningModule.sortOrder));

      return { modules };
    }),
});

// ---------------------------------------------------------------------------
// Combined learning router
// ---------------------------------------------------------------------------

export const learningRouter = router({
  content: contentRouter,
  module: moduleRouter,
  assignment: assignmentRouter,
  completions: completionsRouter,
  progress: progressRouter,
});
