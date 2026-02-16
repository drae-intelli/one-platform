import { db } from "@one-platform/db";
import { and, eq, sql } from "@one-platform/db/drizzle";
import { gqAttempt, gqOffering } from "@one-platform/db/schema/gq";
import type { GqAttemptStatus } from "@one-platform/shared";
import { isValidGqAttemptTransition } from "@one-platform/shared";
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

interface AttemptRecordInput {
  id?: string;
  userId: string;
  gqOfferingId: string;
  status: GqAttemptStatus;
  score0_100?: number | null;
  takenAt?: string | null;
  evidenceUrl?: string | null;
  source?: string | null;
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

/** Handles creating a new GQ attempt with auto-incrementing attemptNumber. */
async function createAttempt(
  input: AttemptRecordInput
): Promise<{ attemptId: string; auditAction: string }> {
  if (input.status !== "not_started") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "New attempts must start with 'not_started' status",
    });
  }

  // Check offering is active
  const offeringRows = await db
    .select({ isActive: gqOffering.isActive })
    .from(gqOffering)
    .where(eq(gqOffering.id, input.gqOfferingId));

  const offering = offeringRows[0];
  if (!offering) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "GQ offering not found",
    });
  }
  if (!offering.isActive) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot create attempt for a deactivated offering",
    });
  }

  // Auto-increment attemptNumber
  const maxRows = await db
    .select({
      maxNum: sql<number>`coalesce(max(${gqAttempt.attemptNumber}), 0)`,
    })
    .from(gqAttempt)
    .where(
      and(
        eq(gqAttempt.userId, input.userId),
        eq(gqAttempt.gqOfferingId, input.gqOfferingId)
      )
    );

  const nextNumber = (maxRows[0]?.maxNum ?? 0) + 1;

  const insertedRows = await db
    .insert(gqAttempt)
    .values({
      userId: input.userId,
      gqOfferingId: input.gqOfferingId,
      attemptNumber: nextNumber,
      status: input.status,
      score0_100:
        input.score0_100 != null ? String(input.score0_100) : undefined,
      takenAt: input.takenAt ? new Date(input.takenAt) : undefined,
      evidenceUrl: input.evidenceUrl ?? undefined,
      source: input.source ?? undefined,
    })
    .returning({ id: gqAttempt.id });

  const row = insertedRows[0];
  if (!row) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create GQ attempt",
    });
  }

  return { attemptId: row.id, auditAction: "gq.attempt.created" };
}

/** Audit action map for GQ attempt status transitions. */
const GQ_AUDIT_ACTIONS: Record<GqAttemptStatus, string> = {
  not_started: "gq.attempt.created",
  in_progress: "gq.attempt.began",
  completed: "gq.attempt.completed",
  expired: "gq.attempt.expired",
};

/** Validates a GQ attempt status transition and returns the audit action. */
function validateTransitionAndGetAuditAction(
  currentStatus: GqAttemptStatus,
  nextStatus: GqAttemptStatus,
  input: AttemptRecordInput
): string {
  if (nextStatus === currentStatus) {
    return "gq.attempt.updated";
  }

  if (!isValidGqAttemptTransition(currentStatus, nextStatus)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invalid GQ attempt status transition from '${currentStatus}' to '${nextStatus}'`,
    });
  }

  if (nextStatus === "completed") {
    if (input.score0_100 == null) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Completed attempts require score0_100",
      });
    }
    if (!input.takenAt) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Completed attempts require takenAt",
      });
    }
  }

  return GQ_AUDIT_ACTIONS[nextStatus] ?? "gq.attempt.updated";
}

/** Builds the DB update values from input. */
function buildAttemptUpdateValues(
  input: AttemptRecordInput
): Record<string, unknown> {
  const values: Record<string, unknown> = { status: input.status };
  if (input.score0_100 !== undefined) {
    values.score0_100 =
      input.score0_100 != null ? String(input.score0_100) : null;
  }
  if (input.takenAt !== undefined) {
    values.takenAt = input.takenAt ? new Date(input.takenAt) : null;
  }
  if (input.evidenceUrl !== undefined) {
    values.evidenceUrl = input.evidenceUrl;
  }
  if (input.source !== undefined) {
    values.source = input.source;
  }
  if (input.status === "expired") {
    values.expiresAt = new Date();
  }
  return values;
}

/** Handles updating an existing GQ attempt with status transition validation. */
async function updateAttempt(
  attemptId: string,
  input: AttemptRecordInput
): Promise<string> {
  const existingRows = await db
    .select({ id: gqAttempt.id, status: gqAttempt.status })
    .from(gqAttempt)
    .where(eq(gqAttempt.id, attemptId));

  const existing = existingRows[0];
  if (!existing) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "GQ attempt not found",
    });
  }

  const currentStatus = existing.status as GqAttemptStatus;
  const auditAction = validateTransitionAndGetAuditAction(
    currentStatus,
    input.status,
    input
  );

  const updateValues = buildAttemptUpdateValues(input);

  await db
    .update(gqAttempt)
    .set(updateValues)
    .where(eq(gqAttempt.id, attemptId));

  return auditAction;
}

// ---------------------------------------------------------------------------
// Offerings sub-router (1 endpoint)
// ---------------------------------------------------------------------------

const offeringsRouter = router({
  list: protectedProcedure
    .input(z.object({ includeInactive: z.boolean().optional() }))
    .use(
      withAuthorization({
        functionalArea: "gq.offerings",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      const rows = await db
        .select({
          id: gqOffering.id,
          name: gqOffering.name,
          category: gqOffering.category,
          isActive: gqOffering.isActive,
        })
        .from(gqOffering)
        .where(
          input.includeInactive ? undefined : eq(gqOffering.isActive, true)
        );

      return { offerings: rows };
    }),
});

// ---------------------------------------------------------------------------
// Attempts sub-router (3 endpoints)
// ---------------------------------------------------------------------------

const attemptsRouter = router({
  listByUser: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "gq.attempts",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const attempts = await db
        .select({
          id: gqAttempt.id,
          gqOfferingId: gqAttempt.gqOfferingId,
          attemptNumber: gqAttempt.attemptNumber,
          status: gqAttempt.status,
          score0_100: gqAttempt.score0_100,
          takenAt: gqAttempt.takenAt,
          evidenceUrl: gqAttempt.evidenceUrl,
        })
        .from(gqAttempt)
        .where(eq(gqAttempt.userId, input.userId))
        .orderBy(gqAttempt.gqOfferingId, gqAttempt.attemptNumber);

      return { attempts };
    }),

  record: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        userId: z.string(),
        gqOfferingId: z.string().uuid(),
        status: z.enum(["not_started", "in_progress", "completed", "expired"]),
        score0_100: z.number().min(0).max(100).nullable().optional(),
        takenAt: z.string().nullable().optional(),
        evidenceUrl: z.string().nullable().optional(),
        source: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<AttemptRecordInput>({
        functionalArea: "gq.attempts",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      let attemptId: string;
      let auditAction: string;

      if (input.id) {
        auditAction = await updateAttempt(input.id, input);
        attemptId = input.id;
      } else {
        const result = await createAttempt(input);
        attemptId = result.attemptId;
        auditAction = result.auditAction;
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "gq_attempt",
        entityId: attemptId,
        newValue: input,
      });

      return { attemptId };
    }),

  latestByOffering: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "gq.attempts",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      // Subquery: max attemptNumber per (userId, gqOfferingId)
      const maxAttempts = db
        .select({
          gqOfferingId: gqAttempt.gqOfferingId,
          maxNum: sql<number>`max(${gqAttempt.attemptNumber})`.as("max_num"),
        })
        .from(gqAttempt)
        .where(eq(gqAttempt.userId, input.userId))
        .groupBy(gqAttempt.gqOfferingId)
        .as("max_attempts");

      const latest = await db
        .select({
          gqOfferingId: gqAttempt.gqOfferingId,
          attemptId: gqAttempt.id,
          status: gqAttempt.status,
          score0_100: gqAttempt.score0_100,
          takenAt: gqAttempt.takenAt,
        })
        .from(gqAttempt)
        .innerJoin(
          maxAttempts,
          and(
            eq(gqAttempt.gqOfferingId, maxAttempts.gqOfferingId),
            eq(gqAttempt.attemptNumber, maxAttempts.maxNum)
          )
        )
        .where(eq(gqAttempt.userId, input.userId));

      return { latest };
    }),
});

// ---------------------------------------------------------------------------
// Derived status aggregator (1 endpoint)
// ---------------------------------------------------------------------------

const computeStatus = protectedProcedure
  .input(z.object({ userId: z.string() }))
  .use(
    withAuthorization<UserIdInput>({
      functionalArea: "gq.attempts",
      requiredLevel: "view",
      resolveContext: resolveSelfScope,
    })
  )
  .query(async ({ input }) => {
    // Total offerings count
    const offeringCountRows = await db
      .select({ count: sql<number>`count(*)` })
      .from(gqOffering)
      .where(eq(gqOffering.isActive, true));

    const totalOfferings = offeringCountRows[0]?.count ?? 0;

    // Completed count + last taken date
    const completedRows = await db
      .select({
        completedCount: sql<number>`count(distinct ${gqAttempt.gqOfferingId})`,
        lastTakenAt: sql<string | null>`max(${gqAttempt.takenAt})`,
      })
      .from(gqAttempt)
      .where(
        and(
          eq(gqAttempt.userId, input.userId),
          eq(gqAttempt.status, "completed")
        )
      );

    const completedCount = completedRows[0]?.completedCount ?? 0;
    const lastTakenAt = completedRows[0]?.lastTakenAt ?? null;

    // Per-offering latest status (reuse latestByOffering logic)
    const maxAttempts = db
      .select({
        gqOfferingId: gqAttempt.gqOfferingId,
        maxNum: sql<number>`max(${gqAttempt.attemptNumber})`.as("max_num"),
      })
      .from(gqAttempt)
      .where(eq(gqAttempt.userId, input.userId))
      .groupBy(gqAttempt.gqOfferingId)
      .as("max_attempts");

    const perOffering = await db
      .select({
        gqOfferingId: gqAttempt.gqOfferingId,
        offeringName: gqOffering.name,
        status: gqAttempt.status,
        score0_100: gqAttempt.score0_100,
        takenAt: gqAttempt.takenAt,
      })
      .from(gqAttempt)
      .innerJoin(
        maxAttempts,
        and(
          eq(gqAttempt.gqOfferingId, maxAttempts.gqOfferingId),
          eq(gqAttempt.attemptNumber, maxAttempts.maxNum)
        )
      )
      .innerJoin(gqOffering, eq(gqAttempt.gqOfferingId, gqOffering.id))
      .where(eq(gqAttempt.userId, input.userId));

    return {
      totalOfferings,
      completedCount,
      lastTakenAt,
      perOffering,
    };
  });

// ---------------------------------------------------------------------------
// Combined GQ router
// ---------------------------------------------------------------------------

export const gqRouter = router({
  offerings: offeringsRouter,
  attempts: attemptsRouter,
  computeStatus,
});
