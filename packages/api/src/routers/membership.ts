import { db } from "@one-platform/db";
import { and, eq, gte, isNull, or } from "@one-platform/db/drizzle";
import {
  cohortMembership,
  deliveryPod,
  deliveryPodMembership,
  project,
} from "@one-platform/db/schema/structure";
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

type PodAssignInput = {
  deliveryPodId: string;
  userId: string;
  memberRole?: "lead" | "member";
  utilizationPct?: number;
  effectiveFrom: string;
};

type PodEndInput = {
  membershipId: string;
  effectiveTo: string;
};

type CohortAddInput = {
  cohortId: string;
  userId: string;
  effectiveFrom: string;
};

type CohortEndInput = {
  membershipId: string;
  effectiveTo: string;
};

// ---------------------------------------------------------------------------
// Pod membership sub-router
// ---------------------------------------------------------------------------

const podMembershipRouter = router({
  assign: protectedProcedure
    .input(
      z.object({
        deliveryPodId: z.string().uuid(),
        userId: z.string(),
        memberRole: z.enum(["lead", "member"]).optional(),
        utilizationPct: z.number().min(0).max(100).optional(),
        effectiveFrom: z.string(),
      })
    )
    .use(
      withAuthorization<PodAssignInput>({
        functionalArea: "delivery.membership",
        requiredLevel: "create",
        resolveContext: async ({ input }) => {
          const podRows = await db
            .select({ projectId: deliveryPod.projectId })
            .from(deliveryPod)
            .where(eq(deliveryPod.id, input.deliveryPodId));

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
            deliveryPodId: input.deliveryPodId,
            projectId: pod.projectId,
            organizationId: proj?.organizationId,
            domainId: proj?.domainId,
          };
        },
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check for overlapping active membership for same (pod, user)
      const overlapping = await db
        .select({ id: deliveryPodMembership.id })
        .from(deliveryPodMembership)
        .where(
          and(
            eq(deliveryPodMembership.deliveryPodId, input.deliveryPodId),
            eq(deliveryPodMembership.userId, input.userId),
            or(
              isNull(deliveryPodMembership.effectiveTo),
              gte(deliveryPodMembership.effectiveTo, input.effectiveFrom)
            )
          )
        );

      if (overlapping.length > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "An active or overlapping membership already exists for this user in this pod",
        });
      }

      const values: Record<string, unknown> = {
        deliveryPodId: input.deliveryPodId,
        userId: input.userId,
        effectiveFrom: input.effectiveFrom,
      };
      if (input.memberRole !== undefined) {
        values.memberRole = input.memberRole;
      }
      if (input.utilizationPct !== undefined) {
        values.utilizationPct = String(input.utilizationPct);
      }

      const insertedRows = await db
        .insert(deliveryPodMembership)
        .values(values as typeof deliveryPodMembership.$inferInsert)
        .returning({ id: deliveryPodMembership.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create pod membership",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "delivery_pod_membership.created",
        entityType: "delivery_pod_membership",
        entityId: row.id,
        newValue: input,
      });

      return { membershipId: row.id };
    }),

  end: protectedProcedure
    .input(
      z.object({
        membershipId: z.string().uuid(),
        effectiveTo: z.string(),
      })
    )
    .use(
      withAuthorization<PodEndInput>({
        functionalArea: "delivery.membership",
        requiredLevel: "edit",
        resolveContext: async ({ input }) => {
          const membershipRows = await db
            .select({
              deliveryPodId: deliveryPodMembership.deliveryPodId,
            })
            .from(deliveryPodMembership)
            .where(eq(deliveryPodMembership.id, input.membershipId));

          const membership = membershipRows[0];
          if (!membership) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Membership not found",
            });
          }

          const podRows = await db
            .select({ projectId: deliveryPod.projectId })
            .from(deliveryPod)
            .where(eq(deliveryPod.id, membership.deliveryPodId));

          const pod = podRows[0];
          if (!pod) {
            return { deliveryPodId: membership.deliveryPodId };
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
            deliveryPodId: membership.deliveryPodId,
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
        .from(deliveryPodMembership)
        .where(eq(deliveryPodMembership.id, input.membershipId));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Membership not found",
        });
      }

      if (existing.effectiveTo) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This membership has already been ended",
        });
      }

      await db
        .update(deliveryPodMembership)
        .set({ effectiveTo: input.effectiveTo })
        .where(eq(deliveryPodMembership.id, input.membershipId));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "delivery_pod_membership.ended",
        entityType: "delivery_pod_membership",
        entityId: input.membershipId,
        oldValue: { effectiveTo: existing.effectiveTo },
        newValue: { effectiveTo: input.effectiveTo },
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Cohort membership sub-router
// ---------------------------------------------------------------------------

const cohortMembershipRouter = router({
  add: protectedProcedure
    .input(
      z.object({
        cohortId: z.string().uuid(),
        userId: z.string(),
        effectiveFrom: z.string(),
      })
    )
    .use(
      withAuthorization<CohortAddInput>({
        functionalArea: "academy.cohort_membership",
        requiredLevel: "create",
        resolveContext: ({ input }) => ({ cohortId: input.cohortId }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check for overlapping active membership for same (cohort, user)
      const overlapping = await db
        .select({ id: cohortMembership.id })
        .from(cohortMembership)
        .where(
          and(
            eq(cohortMembership.cohortId, input.cohortId),
            eq(cohortMembership.userId, input.userId),
            or(
              isNull(cohortMembership.effectiveTo),
              gte(cohortMembership.effectiveTo, input.effectiveFrom)
            )
          )
        );

      if (overlapping.length > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "An active or overlapping membership already exists for this user in this cohort",
        });
      }

      const insertedRows = await db
        .insert(cohortMembership)
        .values({
          cohortId: input.cohortId,
          userId: input.userId,
          effectiveFrom: input.effectiveFrom,
        })
        .returning({ id: cohortMembership.id });

      const row = insertedRows[0];
      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create cohort membership",
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "cohort_membership.created",
        entityType: "cohort_membership",
        entityId: row.id,
        newValue: input,
      });

      return { membershipId: row.id };
    }),

  end: protectedProcedure
    .input(
      z.object({
        membershipId: z.string().uuid(),
        effectiveTo: z.string(),
      })
    )
    .use(
      withAuthorization<CohortEndInput>({
        functionalArea: "academy.cohort_membership",
        requiredLevel: "edit",
        resolveContext: async ({ input }) => {
          const membershipRows = await db
            .select({ cohortId: cohortMembership.cohortId })
            .from(cohortMembership)
            .where(eq(cohortMembership.id, input.membershipId));

          const membership = membershipRows[0];
          if (!membership) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Membership not found",
            });
          }
          return { cohortId: membership.cohortId };
        },
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select()
        .from(cohortMembership)
        .where(eq(cohortMembership.id, input.membershipId));

      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Membership not found",
        });
      }

      if (existing.effectiveTo) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This membership has already been ended",
        });
      }

      await db
        .update(cohortMembership)
        .set({ effectiveTo: input.effectiveTo })
        .where(eq(cohortMembership.id, input.membershipId));

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "cohort_membership.ended",
        entityType: "cohort_membership",
        entityId: input.membershipId,
        oldValue: { effectiveTo: existing.effectiveTo },
        newValue: { effectiveTo: input.effectiveTo },
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Combined membership router
// ---------------------------------------------------------------------------

export const membershipRouter = router({
  pod: podMembershipRouter,
  cohort: cohortMembershipRouter,
});
