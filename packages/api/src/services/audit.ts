import { db } from "@one-platform/db";
import { auditLog } from "@one-platform/db/schema/governance";
import { logger } from "@one-platform/shared";

export type AuditEntry = {
  /** The user performing the action. Null for system-initiated actions. */
  actorUserId: string | null;
  /** Standardized action name (e.g., "permission.created", "invoice.approved"). */
  action: string;
  /** The type of entity being acted upon (e.g., "permission_assignment", "invoice"). */
  entityType: string;
  /** The ID of the entity being acted upon. */
  entityId: string;
  /** The previous state of the entity, if applicable. */
  oldValue?: unknown;
  /** The new state of the entity, if applicable. */
  newValue?: unknown;
  /** Additional context (e.g., requestId, reason). */
  metadata?: unknown;
};

/**
 * Writes an entry to the audit_log table.
 * Errors are caught and logged rather than propagated, so audit failures
 * do not break the primary operation.
 */
export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await db.insert(auditLog).values({
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      oldValue: entry.oldValue ?? null,
      newValue: entry.newValue ?? null,
      metadata: entry.metadata ?? null,
    });
  } catch (error) {
    logger.error("Failed to write audit log", {
      error: error instanceof Error ? error.message : String(error),
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
    });
  }
}
