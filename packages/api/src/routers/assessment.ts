import { db } from "@one-platform/db";
import {
  and,
  desc,
  eq,
  gte,
  isNull,
  lte,
  or,
  sql,
} from "@one-platform/db/drizzle";
import {
  assessmentAggregate,
  assessmentPeriod,
  assessmentSectionScore,
  assessmentSubmission,
  interventionPlan,
  raterWeightConfiguration,
} from "@one-platform/db/schema/assessment";
import { gqAttempt } from "@one-platform/db/schema/gq";
import { personProfile } from "@one-platform/db/schema/people";
import type { InterventionStatus, JobReadyBand } from "@one-platform/shared";
import { isValidInterventionTransition } from "@one-platform/shared";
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

interface PeriodEnsureInput {
  userId: string;
  year: number;
  month: number;
}

interface SubmissionCreateInput {
  assessmentPeriodId: string;
  raterUserId?: string;
  raterType: string;
}

interface SubmissionIdInput {
  submissionId: string;
}

interface AggregateRecalcInput {
  assessmentPeriodId: string;
}

interface InterventionUpsertInput {
  id?: string;
  assessmentPeriodId: string;
  ownerUserId?: string | null;
  interventionType: string;
  timeline?: string | null;
  successMetric?: string | null;
  status: string;
}

interface UserIdInput {
  userId: string;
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

const SCORED_SECTIONS = [
  "attendance",
  "execution",
  "culture",
  "academy",
  "impact",
] as const;

/** Derive the jobReadyBand from a numeric score. */
function deriveBand(score: number): JobReadyBand {
  if (score >= 80) {
    return "ready_now";
  }
  if (score >= 60) {
    return "near_ready";
  }
  if (score >= 40) {
    return "developing";
  }
  return "not_ready";
}

/** Derive audit action from intervention status. */
function deriveInterventionAuditAction(
  isNew: boolean,
  status: InterventionStatus
): string {
  if (isNew) {
    return "assessment.intervention.created";
  }
  switch (status) {
    case "in_progress":
      return "assessment.intervention.started";
    case "completed":
      return "assessment.intervention.completed";
    case "cancelled":
      return "assessment.intervention.cancelled";
    default:
      return "assessment.intervention.updated";
  }
}

// ---------------------------------------------------------------------------
// Period sub-router (1 endpoint)
// ---------------------------------------------------------------------------

const periodRouter = router({
  ensure: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        year: z.number().int(),
        month: z.number().int().min(1).max(12),
      })
    )
    .use(
      withAuthorization<PeriodEnsureInput>({
        functionalArea: "assessment.periods",
        requiredLevel: "create",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check for existing period
      const existingRows = await db
        .select({ id: assessmentPeriod.id })
        .from(assessmentPeriod)
        .where(
          and(
            eq(assessmentPeriod.userId, input.userId),
            eq(assessmentPeriod.periodYear, input.year),
            eq(assessmentPeriod.periodMonth, input.month)
          )
        );

      const existing = existingRows[0];
      if (existing) {
        return { assessmentPeriodId: existing.id };
      }

      const insertedRows = await db
        .insert(assessmentPeriod)
        .values({
          userId: input.userId,
          periodYear: input.year,
          periodMonth: input.month,
        })
        .returning({ id: assessmentPeriod.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create assessment period",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "assessment.period.ensured",
        entityType: "assessment_period",
        entityId: row.id,
        newValue: input,
      });

      return { assessmentPeriodId: row.id };
    }),
});

// ---------------------------------------------------------------------------
// Submission sub-router (3 endpoints)
// ---------------------------------------------------------------------------

/** Create a new submission with snapshot fields from person_profile. */
async function buildNewSubmission(
  assessmentPeriodId: string,
  raterUserId: string,
  raterType: string,
  periodUserId: string
): Promise<{ submissionId: string }> {
  // Fetch person profile for snapshot
  const profileRows = await db
    .select({
      roleTitle: personProfile.roleTitle,
      engagementType: personProfile.engagementType,
    })
    .from(personProfile)
    .where(eq(personProfile.userId, periodUserId));

  const profile = profileRows[0];

  const insertedRows = await db
    .insert(assessmentSubmission)
    .values({
      assessmentPeriodId,
      raterUserId,
      raterType: raterType as
        | "team_lead"
        | "coach"
        | "peer"
        | "cross_functional"
        | "self"
        | "client_stakeholder",
      state: "draft",
      snapshotRoleType: profile?.roleTitle ?? "unknown",
    })
    .returning({ id: assessmentSubmission.id });

  const row = insertedRows[0];
  if (!row) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create assessment submission",
    });
  }

  return { submissionId: row.id };
}

const submissionRouter = router({
  createOrGetDraft: protectedProcedure
    .input(
      z.object({
        assessmentPeriodId: z.string().uuid(),
        raterUserId: z.string().optional(),
        raterType: z.enum([
          "team_lead",
          "coach",
          "peer",
          "cross_functional",
          "self",
          "client_stakeholder",
        ]),
      })
    )
    .use(
      withAuthorization<SubmissionCreateInput>({
        functionalArea: "assessment.submissions",
        requiredLevel: "create",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const raterUserId = input.raterUserId ?? ctx.session.user.id;

      // Check for existing submission for this rater on this period
      const existingRows = await db
        .select({
          id: assessmentSubmission.id,
          state: assessmentSubmission.state,
        })
        .from(assessmentSubmission)
        .where(
          and(
            eq(
              assessmentSubmission.assessmentPeriodId,
              input.assessmentPeriodId
            ),
            eq(assessmentSubmission.raterUserId, raterUserId)
          )
        );

      const existing = existingRows[0];
      if (existing) {
        return { submissionId: existing.id, state: existing.state };
      }

      // Fetch the period to get the assessed user
      const periodRows = await db
        .select({ userId: assessmentPeriod.userId })
        .from(assessmentPeriod)
        .where(eq(assessmentPeriod.id, input.assessmentPeriodId));

      const period = periodRows[0];
      if (!period) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assessment period not found",
        });
      }

      const { submissionId } = await buildNewSubmission(
        input.assessmentPeriodId,
        raterUserId,
        input.raterType,
        period.userId
      );

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "assessment.submission.created",
        entityType: "assessment_submission",
        entityId: submissionId,
        newValue: input,
      });

      return { submissionId, state: "draft" as const };
    }),

  saveDraft: protectedProcedure
    .input(
      z.object({
        submissionId: z.string().uuid(),
        sections: z.array(
          z.object({
            section: z.enum([
              "attendance",
              "execution",
              "culture",
              "academy",
              "impact",
              "risk_support",
              "development_plan",
              "overall_notes",
            ]),
            score0_100: z.number().min(0).max(100).nullable().optional(),
            notes: z.string().nullable().optional(),
            evidence: z.unknown().optional(),
          })
        ),
      })
    )
    .use(
      withAuthorization<SubmissionIdInput>({
        functionalArea: "assessment.submissions",
        requiredLevel: "edit",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Verify submission exists and is in draft state
      const submissionRows = await db
        .select({
          id: assessmentSubmission.id,
          state: assessmentSubmission.state,
        })
        .from(assessmentSubmission)
        .where(eq(assessmentSubmission.id, input.submissionId));

      const submission = submissionRows[0];
      if (!submission) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assessment submission not found",
        });
      }
      if (submission.state !== "draft") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot save draft: submission is already submitted",
        });
      }

      // Upsert each section score
      for (const section of input.sections) {
        const existingScoreRows = await db
          .select({ id: assessmentSectionScore.id })
          .from(assessmentSectionScore)
          .where(
            and(
              eq(
                assessmentSectionScore.assessmentSubmissionId,
                input.submissionId
              ),
              eq(assessmentSectionScore.section, section.section)
            )
          );

        const existingScore = existingScoreRows[0];

        if (existingScore) {
          await db
            .update(assessmentSectionScore)
            .set({
              score0_100:
                section.score0_100 !== undefined
                  ? section.score0_100?.toString()
                  : undefined,
              notes: section.notes ?? undefined,
              evidence: section.evidence ?? undefined,
            })
            .where(eq(assessmentSectionScore.id, existingScore.id));
        } else {
          await db.insert(assessmentSectionScore).values({
            assessmentSubmissionId: input.submissionId,
            section: section.section,
            score0_100: section.score0_100?.toString() ?? undefined,
            notes: section.notes ?? undefined,
            evidence: section.evidence ?? undefined,
          });
        }
      }

      // Update lastSavedAt on the submission
      await db
        .update(assessmentSubmission)
        .set({ lastSavedAt: new Date() })
        .where(eq(assessmentSubmission.id, input.submissionId));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "assessment.submission.saved_draft",
        entityType: "assessment_submission",
        entityId: input.submissionId,
        newValue: { sectionCount: input.sections.length },
      });

      return { ok: true as const };
    }),

  submit: protectedProcedure
    .input(z.object({ submissionId: z.string().uuid() }))
    .use(
      withAuthorization<SubmissionIdInput>({
        functionalArea: "assessment.submissions",
        requiredLevel: "edit",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const submissionRows = await db
        .select({
          id: assessmentSubmission.id,
          state: assessmentSubmission.state,
        })
        .from(assessmentSubmission)
        .where(eq(assessmentSubmission.id, input.submissionId));

      const submission = submissionRows[0];
      if (!submission) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assessment submission not found",
        });
      }
      if (submission.state !== "draft") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Submission is already submitted",
        });
      }

      const now = new Date();
      await db
        .update(assessmentSubmission)
        .set({ state: "submitted", submittedAt: now })
        .where(eq(assessmentSubmission.id, input.submissionId));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "assessment.submission.submitted",
        entityType: "assessment_submission",
        entityId: input.submissionId,
        newValue: { submittedAt: now.toISOString() },
      });

      return { ok: true as const, submittedAt: now.toISOString() };
    }),
});

// ---------------------------------------------------------------------------
// Aggregate sub-router (1 endpoint)
// ---------------------------------------------------------------------------

/** Compute weighted section scores from submitted submissions. */
async function computeWeightedScores(periodId: string): Promise<{
  sectionScores: Record<string, number | null>;
  jobReadyScore: number;
  band: JobReadyBand;
}> {
  // 1. Fetch all submitted submissions for the period
  const submissions = await db
    .select({
      id: assessmentSubmission.id,
      raterType: assessmentSubmission.raterType,
    })
    .from(assessmentSubmission)
    .where(
      and(
        eq(assessmentSubmission.assessmentPeriodId, periodId),
        eq(assessmentSubmission.state, "submitted")
      )
    );

  if (submissions.length === 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No submitted assessments found for this period",
    });
  }

  // 2. Fetch rater weight config (active ones)
  const today = new Date().toISOString().slice(0, 10);
  const raterWeights = await db
    .select({
      raterType: raterWeightConfiguration.raterType,
      weight: raterWeightConfiguration.weight,
    })
    .from(raterWeightConfiguration)
    .where(
      and(
        lte(raterWeightConfiguration.effectiveFrom, today),
        or(
          isNull(raterWeightConfiguration.effectiveTo),
          gte(raterWeightConfiguration.effectiveTo, today)
        )
      )
    );

  const raterWeightMap = new Map<string, number>();
  for (const rw of raterWeights) {
    raterWeightMap.set(rw.raterType, Number(rw.weight));
  }

  // 3. Fetch all section scores for the submitted submissions
  const submissionIds = submissions.map((s) => s.id);
  const allScores = await db
    .select({
      assessmentSubmissionId: assessmentSectionScore.assessmentSubmissionId,
      section: assessmentSectionScore.section,
      score0_100: assessmentSectionScore.score0_100,
    })
    .from(assessmentSectionScore)
    .where(
      sql`${assessmentSectionScore.assessmentSubmissionId} = ANY(${submissionIds})`
    );

  // 4. Compute weighted average per section across raters
  const sectionTotals: Record<
    string,
    { weightedSum: number; totalWeight: number }
  > = {};

  for (const section of SCORED_SECTIONS) {
    sectionTotals[section] = { weightedSum: 0, totalWeight: 0 };
  }

  for (const submission of submissions) {
    const raterWeight = raterWeightMap.get(submission.raterType) ?? 1;
    const scores = allScores.filter(
      (s) => s.assessmentSubmissionId === submission.id
    );

    for (const score of scores) {
      const bucket = sectionTotals[score.section];
      if (score.score0_100 !== null && bucket) {
        const numeric = Number(score.score0_100);
        bucket.weightedSum += numeric * raterWeight;
        bucket.totalWeight += raterWeight;
      }
    }
  }

  // Compute section averages
  const sectionScores: Record<string, number | null> = {};
  let totalSectionScore = 0;
  let scoredSectionCount = 0;

  for (const section of SCORED_SECTIONS) {
    const bucket = sectionTotals[section];
    const weightedSum = bucket?.weightedSum ?? 0;
    const totalWeight = bucket?.totalWeight ?? 0;
    if (totalWeight > 0) {
      const avg = weightedSum / totalWeight;
      sectionScores[section] = Math.round(avg * 100) / 100;
      totalSectionScore += avg;
      scoredSectionCount++;
    } else {
      sectionScores[section] = null;
    }
  }

  // 5. Compute overall job-ready score (equal weight across scored sections)
  const jobReadyScore =
    scoredSectionCount > 0
      ? Math.round((totalSectionScore / scoredSectionCount) * 100) / 100
      : 0;
  const band = deriveBand(jobReadyScore);

  return { sectionScores, jobReadyScore, band };
}

const aggregateRouter = router({
  recalculate: protectedProcedure
    .input(z.object({ assessmentPeriodId: z.string().uuid() }))
    .use(
      withAuthorization<AggregateRecalcInput>({
        functionalArea: "assessment.aggregation",
        requiredLevel: "admin",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { sectionScores, jobReadyScore, band } =
        await computeWeightedScores(input.assessmentPeriodId);

      const now = new Date();

      // Check for existing aggregate
      const existingRows = await db
        .select({ id: assessmentAggregate.id })
        .from(assessmentAggregate)
        .where(
          eq(assessmentAggregate.assessmentPeriodId, input.assessmentPeriodId)
        );

      const existing = existingRows[0];

      if (existing) {
        await db
          .update(assessmentAggregate)
          .set({
            attendanceScore: sectionScores.attendance?.toString() ?? null,
            executionScore: sectionScores.execution?.toString() ?? null,
            cultureScore: sectionScores.culture?.toString() ?? null,
            academyScore: sectionScores.academy?.toString() ?? null,
            impactScore: sectionScores.impact?.toString() ?? null,
            jobReadyScore: jobReadyScore.toString(),
            jobReadyBand: band,
            calculatedAt: now,
          })
          .where(eq(assessmentAggregate.id, existing.id));
      } else {
        await db.insert(assessmentAggregate).values({
          assessmentPeriodId: input.assessmentPeriodId,
          attendanceScore: sectionScores.attendance?.toString() ?? null,
          executionScore: sectionScores.execution?.toString() ?? null,
          cultureScore: sectionScores.culture?.toString() ?? null,
          academyScore: sectionScores.academy?.toString() ?? null,
          impactScore: sectionScores.impact?.toString() ?? null,
          jobReadyScore: jobReadyScore.toString(),
          jobReadyBand: band,
          calculatedAt: now,
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "assessment.aggregate.recalculated",
        entityType: "assessment_aggregate",
        entityId: input.assessmentPeriodId,
        newValue: { jobReadyScore, band, calculatedAt: now.toISOString() },
      });

      return {
        ok: true as const,
        calculatedAt: now.toISOString(),
        jobReadyScore,
        band,
      };
    }),
});

// ---------------------------------------------------------------------------
// Intervention sub-router (1 endpoint)
// ---------------------------------------------------------------------------

/** Create a new intervention plan. */
async function createIntervention(
  input: InterventionUpsertInput
): Promise<string> {
  const insertedRows = await db
    .insert(interventionPlan)
    .values({
      assessmentPeriodId: input.assessmentPeriodId,
      ownerUserId: input.ownerUserId ?? undefined,
      interventionType: input.interventionType,
      timeline: input.timeline ?? undefined,
      successMetric: input.successMetric ?? undefined,
      status: input.status as
        | "planned"
        | "in_progress"
        | "completed"
        | "cancelled",
    })
    .returning({ id: interventionPlan.id });

  const row = insertedRows[0];
  if (!row) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create intervention plan",
    });
  }
  return row.id;
}

/** Update an existing intervention plan with transition validation. */
async function updateIntervention(
  id: string,
  input: InterventionUpsertInput
): Promise<void> {
  const existingRows = await db
    .select({ id: interventionPlan.id, status: interventionPlan.status })
    .from(interventionPlan)
    .where(eq(interventionPlan.id, id));

  const existing = existingRows[0];
  if (!existing) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Intervention plan not found",
    });
  }

  const currentStatus = existing.status as InterventionStatus;
  const nextStatus = input.status as InterventionStatus;

  if (
    currentStatus !== nextStatus &&
    !isValidInterventionTransition(currentStatus, nextStatus)
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invalid intervention status transition from '${currentStatus}' to '${nextStatus}'`,
    });
  }

  await db
    .update(interventionPlan)
    .set({
      ownerUserId: input.ownerUserId ?? undefined,
      interventionType: input.interventionType,
      timeline: input.timeline ?? undefined,
      successMetric: input.successMetric ?? undefined,
      status: nextStatus,
    })
    .where(eq(interventionPlan.id, id));
}

const interventionRouter = router({
  upsert: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        assessmentPeriodId: z.string().uuid(),
        ownerUserId: z.string().nullable().optional(),
        interventionType: z.string().min(1),
        timeline: z.string().nullable().optional(),
        successMetric: z.string().nullable().optional(),
        status: z.enum(["planned", "in_progress", "completed", "cancelled"]),
      })
    )
    .use(
      withAuthorization<InterventionUpsertInput>({
        functionalArea: "assessment.interventions",
        requiredLevel: "edit",
        resolveContext: () => ({}),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const isNew = !input.id;
      let interventionId: string;

      if (input.id) {
        await updateIntervention(input.id, input);
        interventionId = input.id;
      } else {
        interventionId = await createIntervention(input);
      }

      const auditAction = deriveInterventionAuditAction(
        isNew,
        input.status as InterventionStatus
      );

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "intervention_plan",
        entityId: interventionId,
        newValue: input,
      });

      return { interventionId };
    }),
});

// ---------------------------------------------------------------------------
// Profile sub-router (1 endpoint) -- 360 composition
// ---------------------------------------------------------------------------

/** Fetch latest GQ attempt per offering for a user. */
async function fetchGqLatest(userId: string): Promise<
  Array<{
    gqOfferingId: string;
    status: string;
    score0_100: string | null;
    takenAt: Date | null;
  }>
> {
  const maxAttempts = db
    .select({
      gqOfferingId: gqAttempt.gqOfferingId,
      maxNum: sql<number>`max(${gqAttempt.attemptNumber})`.as("max_num"),
    })
    .from(gqAttempt)
    .where(eq(gqAttempt.userId, userId))
    .groupBy(gqAttempt.gqOfferingId)
    .as("max_attempts");

  const latest = await db
    .select({
      gqOfferingId: gqAttempt.gqOfferingId,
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
    .where(eq(gqAttempt.userId, userId));

  return latest;
}

/** Fetch aggregate history for a user's assessment periods. */
async function fetchAggregateHistory(userId: string): Promise<
  Array<{
    assessmentPeriodId: string;
    year: number;
    month: number;
    jobReadyScore: string;
    band: string;
    calculatedAt: Date;
  }>
> {
  const rows = await db
    .select({
      assessmentPeriodId: assessmentAggregate.assessmentPeriodId,
      year: assessmentPeriod.periodYear,
      month: assessmentPeriod.periodMonth,
      jobReadyScore: assessmentAggregate.jobReadyScore,
      band: assessmentAggregate.jobReadyBand,
      calculatedAt: assessmentAggregate.calculatedAt,
    })
    .from(assessmentAggregate)
    .innerJoin(
      assessmentPeriod,
      eq(assessmentAggregate.assessmentPeriodId, assessmentPeriod.id)
    )
    .where(eq(assessmentPeriod.userId, userId))
    .orderBy(
      desc(assessmentPeriod.periodYear),
      desc(assessmentPeriod.periodMonth)
    );

  return rows;
}

const profileRouter = router({
  get360: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        includeHistory: z.boolean().optional(),
      })
    )
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "assessment.reports",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      // 1. Person info
      const profileRows = await db
        .select({
          userId: personProfile.userId,
          fullName: personProfile.fullName,
          roleTitle: personProfile.roleTitle,
          engagementType: personProfile.engagementType,
        })
        .from(personProfile)
        .where(eq(personProfile.userId, input.userId));

      const person = profileRows[0] ?? {
        userId: input.userId,
        fullName: "Unknown",
        roleTitle: null,
        engagementType: null,
      };

      // 2. Latest aggregate
      const history = await fetchAggregateHistory(input.userId);
      const latestAggregate = history[0] ?? null;

      // 3. Active intervention plans
      const interventions = await db
        .select({
          id: interventionPlan.id,
          status: interventionPlan.status,
          interventionType: interventionPlan.interventionType,
          timeline: interventionPlan.timeline,
          successMetric: interventionPlan.successMetric,
        })
        .from(interventionPlan)
        .innerJoin(
          assessmentPeriod,
          eq(interventionPlan.assessmentPeriodId, assessmentPeriod.id)
        )
        .where(eq(assessmentPeriod.userId, input.userId));

      // 4. GQ latest per offering
      const gqLatest = await fetchGqLatest(input.userId);

      return {
        person,
        latestAggregate,
        history: input.includeHistory ? history : undefined,
        interventions,
        gqLatest,
      };
    }),
});

// ---------------------------------------------------------------------------
// Export sub-router (1 endpoint -- stub)
// ---------------------------------------------------------------------------

const exportRouter = router({
  pdf: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        year: z.number().int().optional(),
        month: z.number().int().min(1).max(12).optional(),
      })
    )
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "assessment.reports",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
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
// Combined assessment router
// ---------------------------------------------------------------------------

export const assessmentRouter = router({
  period: periodRouter,
  submission: submissionRouter,
  aggregate: aggregateRouter,
  intervention: interventionRouter,
  profile: profileRouter,
  export: exportRouter,
});
