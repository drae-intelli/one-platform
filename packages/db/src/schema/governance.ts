import {
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { permissionLevelEnum, scopeTypeEnum } from "./enums";

export const permissionAssignment = pgTable(
  "permission_assignment",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    functionalArea: text("functional_area").notNull(),
    level: permissionLevelEnum("level").notNull(),
    scopeType: scopeTypeEnum("scope_type").notNull(),
    scopeId: text("scope_id"),
    effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
    effectiveTo: date("effective_to", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("perm_assign_lookup_idx").on(
      table.userId,
      table.functionalArea,
      table.level,
      table.scopeType,
      table.scopeId
    ),
  ]
);

export const reportingRelationship = pgTable("reporting_relationship", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  managerUserId: text("manager_user_id")
    .notNull()
    .references(() => user.id),
  reportUserId: text("report_user_id")
    .notNull()
    .references(() => user.id),
  relationshipType: text("relationship_type").notNull(),
  purpose: text("purpose"),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    actorUserId: text("actor_user_id").references(() => user.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    metadata: jsonb("metadata"),
  },
  (table) => [
    index("audit_log_entity_idx").on(
      table.entityType,
      table.entityId,
      table.occurredAt
    ),
    index("audit_log_actor_idx").on(table.actorUserId, table.occurredAt),
  ]
);
