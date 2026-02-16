import { db } from "@one-platform/db";
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
} from "@one-platform/db/drizzle";
import {
  personComplianceRecord,
  personEmergencyContact,
  personHealthDisclosure,
  personInterview,
  personProfile,
} from "@one-platform/db/schema/people";
import {
  cohort,
  cohortMembership,
  deliveryPod,
  deliveryPodMembership,
  project,
} from "@one-platform/db/schema/structure";
import type { InterviewStatus, PaginationInput } from "@one-platform/shared";
import {
  isValidInterviewTransition,
  paginationInput,
} from "@one-platform/shared";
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

type PeopleListInput = {
  domainId?: string;
  projectId?: string;
  deliveryPodId?: string;
  cohortId?: string;
  search?: string;
} & PaginationInput;

interface EmergencyUpsertInput {
  id?: string;
  userId: string;
  name: string;
  phone: string;
  relationship: string;
  isPrimary: boolean;
}

interface ComplianceUpsertInput {
  id?: string;
  userId: string;
  complianceType: string;
  status:
    | "not_required"
    | "required"
    | "in_progress"
    | "complete"
    | "expired"
    | "rejected";
  effectiveDate?: string | null;
  expiryDate?: string | null;
  evidenceUrl?: string | null;
  notes?: string | null;
}

interface InterviewUpsertInput {
  id?: string;
  userId: string;
  interviewerUserId?: string | null;
  interviewerName?: string | null;
  status:
    | "scheduled"
    | "completed"
    | "feedback_pending"
    | "recommended"
    | "not_recommended"
    | "on_hold"
    | "cancelled";
  feedback?: string | null;
  interviewedAt?: string | null;
}

interface ProfileUpsertInput {
  userId: string;
  patch: Record<string, unknown>;
}

interface HealthUpdateInput {
  userId: string;
  patch: {
    foodAllergies?: string | null;
    dietaryRestrictions?: string | null;
    medicalConditions?: string | null;
  };
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Resolves self-scope context: returns selfUserId for own record, empty otherwise. */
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

/** Converts a profile patch to DB-compatible values (numeric fields as strings). */
function buildProfilePatch(
  patch: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      result[key] =
        key === "availabilityHoursPerWeek" && value !== null
          ? String(value)
          : value;
    }
  }
  return result;
}

/** Creates a new profile record from a patch (validates fullName present). */
async function createProfile(
  userId: string,
  patch: Record<string, unknown>
): Promise<void> {
  if (!patch.fullName) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "fullName is required when creating a new profile",
    });
  }

  const insertValues: Record<string, unknown> = {
    userId,
    fullName: patch.fullName,
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined && key !== "fullName") {
      insertValues[key] =
        key === "availabilityHoursPerWeek" && value !== null
          ? String(value)
          : value;
    }
  }

  await db
    .insert(personProfile)
    .values(insertValues as typeof personProfile.$inferInsert);
}

/** Handles interview update: validates transitions and returns audit action. */
async function updateInterview(
  interviewId: string,
  input: InterviewUpsertInput
): Promise<string> {
  const existingRows = await db
    .select({ id: personInterview.id, status: personInterview.status })
    .from(personInterview)
    .where(eq(personInterview.id, interviewId));

  const existing = existingRows[0];
  if (!existing) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Interview not found",
    });
  }

  let auditAction = "interview.updated";
  const currentStatus = existing.status as InterviewStatus;
  if (input.status !== currentStatus) {
    if (!isValidInterviewTransition(currentStatus, input.status)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Invalid interview status transition from '${currentStatus}' to '${input.status}'`,
      });
    }
    auditAction = `interview.${input.status}`;
  }

  const updateValues: Record<string, unknown> = { status: input.status };
  if (input.interviewerUserId !== undefined) {
    updateValues.interviewerUserId = input.interviewerUserId;
  }
  if (input.interviewerName !== undefined) {
    updateValues.interviewerName = input.interviewerName;
  }
  if (input.feedback !== undefined) {
    updateValues.feedback = input.feedback;
  }
  if (input.interviewedAt !== undefined) {
    updateValues.interviewedAt = input.interviewedAt
      ? new Date(input.interviewedAt)
      : null;
  }

  await db
    .update(personInterview)
    .set(updateValues)
    .where(eq(personInterview.id, interviewId));

  return auditAction;
}

/** Handles interview creation: validates initial status and inserts. */
async function createInterview(
  input: InterviewUpsertInput
): Promise<{ interviewId: string; auditAction: string }> {
  if (input.status !== "scheduled") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "New interviews must start with 'scheduled' status",
    });
  }

  const insertedRows = await db
    .insert(personInterview)
    .values({
      userId: input.userId,
      interviewerUserId: input.interviewerUserId ?? undefined,
      interviewerName: input.interviewerName ?? undefined,
      status: input.status,
      feedback: input.feedback ?? undefined,
      interviewedAt: input.interviewedAt
        ? new Date(input.interviewedAt)
        : undefined,
    })
    .returning({ id: personInterview.id });

  const row = insertedRows[0];
  if (!row) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create interview",
    });
  }

  return { interviewId: row.id, auditAction: "interview.created" };
}

// ---------------------------------------------------------------------------
// Profile sub-router (3 endpoints)
// ---------------------------------------------------------------------------

const profileRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          domainId: z.string().uuid().optional(),
          projectId: z.string().uuid().optional(),
          deliveryPodId: z.string().uuid().optional(),
          cohortId: z.string().uuid().optional(),
          search: z.string().optional(),
        })
        .merge(paginationInput)
    )
    .use(
      withAuthorization<PeopleListInput>({
        functionalArea: "people.profile",
        requiredLevel: "view",
        resolveContext: () => ({}),
      })
    )
    .query(async ({ input }) => {
      // biome-ignore lint/suspicious/noEvolvingTypes: filter accumulator pattern
      const filters = [];

      // Filter by cohort membership
      if (input.cohortId) {
        const memberUserIds = db
          .select({ userId: cohortMembership.userId })
          .from(cohortMembership)
          .where(
            and(
              eq(cohortMembership.cohortId, input.cohortId),
              isNull(cohortMembership.effectiveTo)
            )
          );
        filters.push(inArray(personProfile.userId, memberUserIds));
      }

      // Filter by delivery pod membership
      if (input.deliveryPodId) {
        const memberUserIds = db
          .select({ userId: deliveryPodMembership.userId })
          .from(deliveryPodMembership)
          .where(
            and(
              eq(deliveryPodMembership.deliveryPodId, input.deliveryPodId),
              isNull(deliveryPodMembership.effectiveTo)
            )
          );
        filters.push(inArray(personProfile.userId, memberUserIds));
      }

      // Filter by project (users in any pod belonging to this project)
      if (input.projectId) {
        const podIds = db
          .select({ id: deliveryPod.id })
          .from(deliveryPod)
          .where(eq(deliveryPod.projectId, input.projectId));
        const memberUserIds = db
          .select({ userId: deliveryPodMembership.userId })
          .from(deliveryPodMembership)
          .where(
            and(
              inArray(deliveryPodMembership.deliveryPodId, podIds),
              isNull(deliveryPodMembership.effectiveTo)
            )
          );
        filters.push(inArray(personProfile.userId, memberUserIds));
      }

      // Filter by domain (users in any pod -> project belonging to this domain)
      if (input.domainId) {
        const projectIds = db
          .select({ id: project.id })
          .from(project)
          .where(eq(project.domainId, input.domainId));
        const podIds = db
          .select({ id: deliveryPod.id })
          .from(deliveryPod)
          .where(inArray(deliveryPod.projectId, projectIds));
        const memberUserIds = db
          .select({ userId: deliveryPodMembership.userId })
          .from(deliveryPodMembership)
          .where(
            and(
              inArray(deliveryPodMembership.deliveryPodId, podIds),
              isNull(deliveryPodMembership.effectiveTo)
            )
          );
        filters.push(inArray(personProfile.userId, memberUserIds));
      }

      // Search by name or email
      if (input.search) {
        const pattern = `%${input.search}%`;
        filters.push(
          or(
            ilike(personProfile.fullName, pattern),
            ilike(personProfile.workEmail, pattern),
            ilike(personProfile.personalEmail, pattern)
          )
        );
      }

      const rows = await db
        .select({
          userId: personProfile.userId,
          fullName: personProfile.fullName,
          photoUrl: personProfile.photoUrl,
          roleTitle: personProfile.roleTitle,
          engagementType: personProfile.engagementType,
          workEmail: personProfile.workEmail,
          personalEmail: personProfile.personalEmail,
        })
        .from(personProfile)
        .where(filters.length > 0 ? and(...filters) : undefined)
        .orderBy(desc(personProfile.createdAt))
        .limit(input.limit + 1);

      const hasMore = rows.length > input.limit;
      const items = hasMore ? rows.slice(0, input.limit) : rows;
      const lastItem = items.at(-1);
      const nextCursor = hasMore && lastItem ? lastItem.userId : undefined;

      return { items, nextCursor };
    }),

  getProfile: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "people.profile",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const rows = await db
        .select({
          userId: personProfile.userId,
          fullName: personProfile.fullName,
          photoUrl: personProfile.photoUrl,
          engagementType: personProfile.engagementType,
          roleTitle: personProfile.roleTitle,
          availabilityText: personProfile.availabilityText,
          availabilityHoursPerWeek: personProfile.availabilityHoursPerWeek,
          personalEmail: personProfile.personalEmail,
          workEmail: personProfile.workEmail,
          contactNumber: personProfile.contactNumber,
          homeLocation: personProfile.homeLocation,
          workLocation: personProfile.workLocation,
          parish: personProfile.parish,
          dob: personProfile.dob,
          resumeUrl: personProfile.resumeUrl,
          fieldOfStudy: personProfile.fieldOfStudy,
          primaryTechStack: personProfile.primaryTechStack,
          slidewareUrl: personProfile.slidewareUrl,
          predictiveIndex: personProfile.predictiveIndex,
        })
        .from(personProfile)
        .where(eq(personProfile.userId, input.userId));

      const profile = rows[0];
      if (!profile) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Profile not found",
        });
      }

      return { profile };
    }),

  upsertProfile: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        patch: z.object({
          fullName: z.string().min(1).optional(),
          photoUrl: z.string().nullable().optional(),
          engagementType: z.string().nullable().optional(),
          roleTitle: z.string().nullable().optional(),
          availabilityText: z.string().nullable().optional(),
          availabilityHoursPerWeek: z.number().nullable().optional(),
          personalEmail: z.string().nullable().optional(),
          workEmail: z.string().nullable().optional(),
          contactNumber: z.string().nullable().optional(),
          homeLocation: z.string().nullable().optional(),
          workLocation: z.string().nullable().optional(),
          parish: z.string().nullable().optional(),
          dob: z.string().nullable().optional(),
          resumeUrl: z.string().nullable().optional(),
          fieldOfStudy: z.string().nullable().optional(),
          primaryTechStack: z.string().nullable().optional(),
          slidewareUrl: z.string().nullable().optional(),
          predictiveIndex: z.string().nullable().optional(),
        }),
      })
    )
    .use(
      withAuthorization<ProfileUpsertInput>({
        functionalArea: "people.profile",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: personProfile.id })
        .from(personProfile)
        .where(eq(personProfile.userId, input.userId));

      if (existingRows[0]) {
        const patch = buildProfilePatch(input.patch);
        if (Object.keys(patch).length > 0) {
          await db
            .update(personProfile)
            .set(patch)
            .where(eq(personProfile.userId, input.userId));
        }
      } else {
        await createProfile(input.userId, input.patch);
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "people.profile.updated",
        entityType: "person_profile",
        entityId: input.userId,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Emergency Contacts sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const emergencyRouter = router({
  list: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "people.emergency_contact",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const contacts = await db
        .select({
          id: personEmergencyContact.id,
          name: personEmergencyContact.name,
          phone: personEmergencyContact.phone,
          relationship: personEmergencyContact.relationship,
          isPrimary: personEmergencyContact.isPrimary,
        })
        .from(personEmergencyContact)
        .where(eq(personEmergencyContact.userId, input.userId));

      return { contacts };
    }),

  upsert: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        userId: z.string(),
        name: z.string().min(1),
        phone: z.string().min(1),
        relationship: z.string().min(1),
        isPrimary: z.boolean(),
      })
    )
    .use(
      withAuthorization<EmergencyUpsertInput>({
        functionalArea: "people.emergency_contact",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      // If marking as primary, unset existing primary contacts for this user
      if (input.isPrimary) {
        await db
          .update(personEmergencyContact)
          .set({ isPrimary: false })
          .where(
            and(
              eq(personEmergencyContact.userId, input.userId),
              eq(personEmergencyContact.isPrimary, true)
            )
          );
      }

      let contactId: string;

      if (input.id) {
        // Update existing
        const existingRows = await db
          .select({ id: personEmergencyContact.id })
          .from(personEmergencyContact)
          .where(eq(personEmergencyContact.id, input.id));

        if (!existingRows[0]) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Emergency contact not found",
          });
        }

        await db
          .update(personEmergencyContact)
          .set({
            name: input.name,
            phone: input.phone,
            relationship: input.relationship,
            isPrimary: input.isPrimary,
          })
          .where(eq(personEmergencyContact.id, input.id));

        contactId = input.id;
      } else {
        // Insert new
        const insertedRows = await db
          .insert(personEmergencyContact)
          .values({
            userId: input.userId,
            name: input.name,
            phone: input.phone,
            relationship: input.relationship,
            isPrimary: input.isPrimary,
          })
          .returning({ id: personEmergencyContact.id });

        const row = insertedRows[0];
        if (!row) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create emergency contact",
          });
        }
        contactId = row.id;
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "people.emergency_contact.updated",
        entityType: "person_emergency_contact",
        entityId: contactId,
        newValue: input,
      });

      return { contactId };
    }),
});

// ---------------------------------------------------------------------------
// Health sub-router (2 endpoints, restricted)
// ---------------------------------------------------------------------------

const healthRouter = router({
  get: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "people.health",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const rows = await db
        .select({
          foodAllergies: personHealthDisclosure.foodAllergies,
          dietaryRestrictions: personHealthDisclosure.dietaryRestrictions,
          medicalConditions: personHealthDisclosure.medicalConditions,
        })
        .from(personHealthDisclosure)
        .where(eq(personHealthDisclosure.userId, input.userId));

      const health = rows[0] ?? {
        foodAllergies: null,
        dietaryRestrictions: null,
        medicalConditions: null,
      };

      return { health };
    }),

  update: protectedProcedure
    .input(
      z.object({
        userId: z.string(),
        patch: z.object({
          foodAllergies: z.string().nullable().optional(),
          dietaryRestrictions: z.string().nullable().optional(),
          medicalConditions: z.string().nullable().optional(),
        }),
      })
    )
    .use(
      withAuthorization<HealthUpdateInput>({
        functionalArea: "people.health",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const existingRows = await db
        .select({ id: personHealthDisclosure.id })
        .from(personHealthDisclosure)
        .where(eq(personHealthDisclosure.userId, input.userId));

      if (existingRows[0]) {
        const patch: Record<string, unknown> = {};
        if (input.patch.foodAllergies !== undefined) {
          patch.foodAllergies = input.patch.foodAllergies;
        }
        if (input.patch.dietaryRestrictions !== undefined) {
          patch.dietaryRestrictions = input.patch.dietaryRestrictions;
        }
        if (input.patch.medicalConditions !== undefined) {
          patch.medicalConditions = input.patch.medicalConditions;
        }

        if (Object.keys(patch).length > 0) {
          await db
            .update(personHealthDisclosure)
            .set(patch)
            .where(eq(personHealthDisclosure.userId, input.userId));
        }
      } else {
        await db.insert(personHealthDisclosure).values({
          userId: input.userId,
          foodAllergies: input.patch.foodAllergies ?? undefined,
          dietaryRestrictions: input.patch.dietaryRestrictions ?? undefined,
          medicalConditions: input.patch.medicalConditions ?? undefined,
        });
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "people.health.updated",
        entityType: "person_health_disclosure",
        entityId: input.userId,
        newValue: input.patch,
      });

      return { ok: true as const };
    }),
});

// ---------------------------------------------------------------------------
// Compliance sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const complianceRouter = router({
  list: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "people.compliance",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const records = await db
        .select({
          id: personComplianceRecord.id,
          complianceType: personComplianceRecord.complianceType,
          status: personComplianceRecord.status,
          effectiveDate: personComplianceRecord.effectiveDate,
          expiryDate: personComplianceRecord.expiryDate,
          evidenceUrl: personComplianceRecord.evidenceUrl,
          notes: personComplianceRecord.notes,
        })
        .from(personComplianceRecord)
        .where(eq(personComplianceRecord.userId, input.userId));

      return { records };
    }),

  upsert: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        userId: z.string(),
        complianceType: z.string().min(1),
        status: z.enum([
          "not_required",
          "required",
          "in_progress",
          "complete",
          "expired",
          "rejected",
        ]),
        effectiveDate: z.string().nullable().optional(),
        expiryDate: z.string().nullable().optional(),
        evidenceUrl: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<ComplianceUpsertInput>({
        functionalArea: "people.compliance",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      let recordId: string;

      if (input.id) {
        const existingRows = await db
          .select({ id: personComplianceRecord.id })
          .from(personComplianceRecord)
          .where(eq(personComplianceRecord.id, input.id));

        if (!existingRows[0]) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Compliance record not found",
          });
        }

        await db
          .update(personComplianceRecord)
          .set({
            complianceType: input.complianceType,
            status: input.status,
            effectiveDate: input.effectiveDate ?? undefined,
            expiryDate: input.expiryDate ?? undefined,
            evidenceUrl: input.evidenceUrl ?? undefined,
            notes: input.notes ?? undefined,
          })
          .where(eq(personComplianceRecord.id, input.id));

        recordId = input.id;
      } else {
        const insertedRows = await db
          .insert(personComplianceRecord)
          .values({
            userId: input.userId,
            complianceType: input.complianceType,
            status: input.status,
            effectiveDate: input.effectiveDate ?? undefined,
            expiryDate: input.expiryDate ?? undefined,
            evidenceUrl: input.evidenceUrl ?? undefined,
            notes: input.notes ?? undefined,
          })
          .returning({ id: personComplianceRecord.id });

        const row = insertedRows[0];
        if (!row) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to create compliance record",
          });
        }
        recordId = row.id;
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: "people.compliance.updated",
        entityType: "person_compliance_record",
        entityId: recordId,
        newValue: input,
      });

      return { recordId };
    }),
});

// ---------------------------------------------------------------------------
// Interview sub-router (2 endpoints)
// ---------------------------------------------------------------------------

const interviewRouter = router({
  list: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .use(
      withAuthorization<UserIdInput>({
        functionalArea: "people.interview",
        requiredLevel: "view",
        resolveContext: resolveSelfScope,
      })
    )
    .query(async ({ input }) => {
      const interviews = await db
        .select({
          id: personInterview.id,
          status: personInterview.status,
          interviewerUserId: personInterview.interviewerUserId,
          interviewerName: personInterview.interviewerName,
          feedback: personInterview.feedback,
          interviewedAt: personInterview.interviewedAt,
        })
        .from(personInterview)
        .where(eq(personInterview.userId, input.userId));

      return { interviews };
    }),

  upsert: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid().optional(),
        userId: z.string(),
        interviewerUserId: z.string().nullable().optional(),
        interviewerName: z.string().nullable().optional(),
        status: z.enum([
          "scheduled",
          "completed",
          "feedback_pending",
          "recommended",
          "not_recommended",
          "on_hold",
          "cancelled",
        ]),
        feedback: z.string().nullable().optional(),
        interviewedAt: z.string().nullable().optional(),
      })
    )
    .use(
      withAuthorization<InterviewUpsertInput>({
        functionalArea: "people.interview",
        requiredLevel: "edit",
        resolveContext: resolveSelfScope,
      })
    )
    .mutation(async ({ ctx, input }) => {
      let interviewId: string;
      let auditAction: string;

      if (input.id) {
        auditAction = await updateInterview(input.id, input);
        interviewId = input.id;
      } else {
        const result = await createInterview(input);
        interviewId = result.interviewId;
        auditAction = result.auditAction;
      }

      await writeAuditLog({
        actorUserId: ctx.session.user.id,
        action: auditAction,
        entityType: "person_interview",
        entityId: interviewId,
        newValue: input,
      });

      return { interviewId };
    }),
});

// ---------------------------------------------------------------------------
// Person Summary aggregator (1 endpoint)
// ---------------------------------------------------------------------------

const getPersonSummary = protectedProcedure
  .input(z.object({ userId: z.string() }))
  .use(
    withAuthorization<UserIdInput>({
      functionalArea: "people.profile",
      requiredLevel: "view",
      resolveContext: resolveSelfScope,
    })
  )
  .query(async ({ input }) => {
    // Profile
    const profileRows = await db
      .select({
        userId: personProfile.userId,
        fullName: personProfile.fullName,
        photoUrl: personProfile.photoUrl,
        roleTitle: personProfile.roleTitle,
        engagementType: personProfile.engagementType,
        workEmail: personProfile.workEmail,
      })
      .from(personProfile)
      .where(eq(personProfile.userId, input.userId));

    const profile = profileRows[0] ?? null;

    // Active pod memberships
    const activePodMemberships = await db
      .select({
        membershipId: deliveryPodMembership.id,
        deliveryPodId: deliveryPodMembership.deliveryPodId,
        podName: deliveryPod.name,
        projectId: deliveryPod.projectId,
        projectName: project.name,
        memberRole: deliveryPodMembership.memberRole,
        effectiveFrom: deliveryPodMembership.effectiveFrom,
      })
      .from(deliveryPodMembership)
      .innerJoin(
        deliveryPod,
        eq(deliveryPodMembership.deliveryPodId, deliveryPod.id)
      )
      .innerJoin(project, eq(deliveryPod.projectId, project.id))
      .where(
        and(
          eq(deliveryPodMembership.userId, input.userId),
          isNull(deliveryPodMembership.effectiveTo)
        )
      );

    // Active cohort memberships
    const activeCohortMemberships = await db
      .select({
        membershipId: cohortMembership.id,
        cohortId: cohortMembership.cohortId,
        cohortName: cohort.name,
        effectiveFrom: cohortMembership.effectiveFrom,
      })
      .from(cohortMembership)
      .innerJoin(cohort, eq(cohortMembership.cohortId, cohort.id))
      .where(
        and(
          eq(cohortMembership.userId, input.userId),
          isNull(cohortMembership.effectiveTo)
        )
      );

    // Compliance summary: count by status + nearest expiry
    const complianceRecords = await db
      .select({
        status: personComplianceRecord.status,
        expiryDate: personComplianceRecord.expiryDate,
      })
      .from(personComplianceRecord)
      .where(eq(personComplianceRecord.userId, input.userId));

    const complianceCounts: Record<string, number> = {};
    let nearestExpiry: string | null = null;
    for (const record of complianceRecords) {
      complianceCounts[record.status] =
        (complianceCounts[record.status] ?? 0) + 1;
      if (
        record.expiryDate &&
        (!nearestExpiry || record.expiryDate < nearestExpiry)
      ) {
        nearestExpiry = record.expiryDate;
      }
    }

    // Latest interview
    const latestInterviewRows = await db
      .select({
        id: personInterview.id,
        status: personInterview.status,
        interviewerName: personInterview.interviewerName,
        interviewedAt: personInterview.interviewedAt,
      })
      .from(personInterview)
      .where(eq(personInterview.userId, input.userId))
      .orderBy(desc(personInterview.createdAt))
      .limit(1);

    const latestInterview = latestInterviewRows[0] ?? null;

    return {
      profile,
      activePodMemberships,
      activeCohortMemberships,
      complianceSummary: {
        counts: complianceCounts,
        nearestExpiry,
      },
      latestInterview,
    };
  });

// ---------------------------------------------------------------------------
// Combined people router
// ---------------------------------------------------------------------------

export const peopleRouter = router({
  list: profileRouter.list,
  getProfile: profileRouter.getProfile,
  upsertProfile: profileRouter.upsertProfile,
  emergency: emergencyRouter,
  health: healthRouter,
  compliance: complianceRouter,
  interview: interviewRouter,
  getPersonSummary,
});
