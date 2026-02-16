import {
  boolean,
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  learningAssignmentScopeTypeEnum,
  learningAssignmentTargetTypeEnum,
  learningCompletionStatusEnum,
  learningContentProgramEnum,
  learningContentStatusEnum,
  learningModuleContentTypeEnum,
  learningModuleStatusEnum,
} from "./enums";
import { domain, organization } from "./structure";

export const learningContent = pgTable("learning_content", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  program: learningContentProgramEnum().notNull(),
  status: learningContentStatusEnum().default("draft").notNull(),
  organizationId: text("organization_id").references(() => organization.id),
  domainId: text("domain_id").references(() => domain.id),
  roleType: text("role_type"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const learningModule = pgTable("learning_module", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  learningContentId: text("learning_content_id")
    .notNull()
    .references(() => learningContent.id),
  title: text("title").notNull(),
  contentType: learningModuleContentTypeEnum("content_type").notNull(),
  url: text("url").notNull(),
  estimatedMinutes: integer("estimated_minutes"),
  sortOrder: integer("sort_order").notNull(),
  isRequiredDefault: boolean("is_required_default").notNull(),
  status: learningModuleStatusEnum().default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const learningAssignment = pgTable("learning_assignment", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  targetType: learningAssignmentTargetTypeEnum("target_type").notNull(),
  targetId: text("target_id").notNull(),
  scopeType: learningAssignmentScopeTypeEnum("scope_type").notNull(),
  learningContentId: text("learning_content_id").references(
    () => learningContent.id
  ),
  learningModuleId: text("learning_module_id").references(
    () => learningModule.id
  ),
  isRequired: boolean("is_required").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  dueDate: date("due_date", { mode: "string" }),
  assignmentSource: text("assignment_source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const learningCompletion = pgTable(
  "learning_completion",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    learningModuleId: text("learning_module_id")
      .notNull()
      .references(() => learningModule.id),
    markedByUserId: text("marked_by_user_id").references(() => user.id),
    status: learningCompletionStatusEnum().default("not_started").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    overrideFlag: boolean("override_flag").default(false).notNull(),
    overrideReason: text("override_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("learning_completion_uq").on(
      table.userId,
      table.learningModuleId
    ),
  ]
);
