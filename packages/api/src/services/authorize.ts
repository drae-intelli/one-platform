import { db } from "@one-platform/db";
import { and, eq, isNull, lte, or, sql } from "@one-platform/db/drizzle";
import { permissionAssignment } from "@one-platform/db/schema/governance";
import type { PermissionLevel, ScopeType } from "@one-platform/shared";

/** Ordered permission levels from lowest to highest. */
const LEVEL_ORDER: Record<PermissionLevel, number> = {
  none: 0,
  view: 1,
  create: 2,
  edit: 3,
  approve: 4,
  admin: 5,
};

/** Returns true if `has` meets or exceeds `needs` in the level hierarchy. */
export const meetsLevel = (
  has: PermissionLevel,
  needs: PermissionLevel
): boolean => LEVEL_ORDER[has] >= LEVEL_ORDER[needs];

/**
 * Target context describes the structural ancestry of the entity being accessed.
 * Callers should populate ALL ancestor IDs so that scope inheritance works naturally.
 * For example, when operating on a delivery pod, provide { deliveryPodId, projectId, domainId, organizationId }.
 */
export type ScopeContext = {
  /** Set to the target user's ID for self-scope checks. */
  selfUserId?: string;
  organizationId?: string;
  domainId?: string;
  projectId?: string;
  deliveryPodId?: string;
  cohortId?: string;
};

export type AuthorizeParams = {
  /** The ID of the user requesting access. */
  userId: string;
  /** The functional area key (e.g., "people.profile", "invoice.submission"). */
  functionalArea: string;
  /** The minimum permission level required. */
  requiredLevel: PermissionLevel;
  /** Structural context describing the target entity's scope ancestry. */
  targetContext: ScopeContext;
};

export type AuthorizeResult = {
  authorized: boolean;
  /** The matching permission, if authorization succeeded. */
  matchedPermission?: {
    id: string;
    level: PermissionLevel;
    scopeType: ScopeType;
    scopeId: string | null;
  };
};

/**
 * Checks whether a single permission's scope matches the provided target context.
 *
 * Scope inheritance is handled naturally because the target context includes
 * all ancestor IDs. A permission scoped to an organization matches any target
 * whose organizationId equals the permission's scope_id.
 */
function scopeMatches(
  scopeType: ScopeType,
  scopeId: string | null,
  targetContext: ScopeContext,
  requestingUserId: string
): boolean {
  switch (scopeType) {
    case "self":
      return targetContext.selfUserId === requestingUserId;
    case "organization":
      return scopeId != null && targetContext.organizationId === scopeId;
    case "domain":
      return scopeId != null && targetContext.domainId === scopeId;
    case "project":
      return scopeId != null && targetContext.projectId === scopeId;
    case "delivery_pod":
      return scopeId != null && targetContext.deliveryPodId === scopeId;
    case "cohort":
      return scopeId != null && targetContext.cohortId === scopeId;
    default:
      return false;
  }
}

/**
 * Core authorization function implementing the Authorization Specification algorithm.
 *
 * 1. Queries permission_assignment for the user + functional area, filtered by effective dates.
 * 2. Filters candidates whose level meets or exceeds the required level.
 * 3. Checks scope match against the target context (with natural inheritance).
 * 4. Returns authorized=true if ANY candidate matches.
 */
export async function authorize(
  params: AuthorizeParams
): Promise<AuthorizeResult> {
  const { userId, functionalArea, requiredLevel, targetContext } = params;
  const today = new Date().toISOString().slice(0, 10);

  const candidates = await db
    .select({
      id: permissionAssignment.id,
      level: permissionAssignment.level,
      scopeType: permissionAssignment.scopeType,
      scopeId: permissionAssignment.scopeId,
    })
    .from(permissionAssignment)
    .where(
      and(
        eq(permissionAssignment.userId, userId),
        eq(permissionAssignment.functionalArea, functionalArea),
        lte(permissionAssignment.effectiveFrom, today),
        or(
          isNull(permissionAssignment.effectiveTo),
          sql`${permissionAssignment.effectiveTo} >= ${today}`
        )
      )
    );

  for (const candidate of candidates) {
    if (!meetsLevel(candidate.level, requiredLevel)) {
      continue;
    }

    if (
      scopeMatches(
        candidate.scopeType,
        candidate.scopeId,
        targetContext,
        userId
      )
    ) {
      return {
        authorized: true,
        matchedPermission: {
          id: candidate.id,
          level: candidate.level,
          scopeType: candidate.scopeType,
          scopeId: candidate.scopeId,
        },
      };
    }
  }

  return { authorized: false };
}
