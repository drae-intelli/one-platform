import {
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  assessmentRaterTypeEnum,
  assessmentSectionEnum,
  assessmentSubmissionStateEnum,
  interventionStatusEnum,
  jobReadyBandEnum,
} from "./enums";

export const assessmentPeriod = pgTable(
  "assessment_period",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    periodYear: integer("period_year").notNull(),
    periodMonth: integer("period_month").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("assessment_period_uq").on(
      table.userId,
      table.periodYear,
      table.periodMonth
    ),
  ]
);

export const assessmentSubmission = pgTable(
  "assessment_submission",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    assessmentPeriodId: text("assessment_period_id")
      .notNull()
      .references(() => assessmentPeriod.id),
    raterUserId: text("rater_user_id")
      .notNull()
      .references(() => user.id),
    raterType: assessmentRaterTypeEnum("rater_type").notNull(),
    state: assessmentSubmissionStateEnum().default("draft").notNull(),
    lastSavedAt: timestamp("last_saved_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    snapshotRoleType: text("snapshot_role_type").notNull(),
    snapshotLevel: text("snapshot_level"),
    snapshotDomainIds: text("snapshot_domain_ids").array(),
    snapshotProjectIds: text("snapshot_project_ids").array(),
    snapshotDeliveryPodIds: text("snapshot_delivery_pod_ids").array(),
    snapshotCohortId: text("snapshot_cohort_id"),
    snapshotTeamLeadId: text("snapshot_team_lead_id"),
    snapshotCoachIds: text("snapshot_coach_ids").array(),
    snapshotWorkMode: text("snapshot_work_mode"),
    snapshotUtilizationTarget: numeric("snapshot_utilization_target", {
      precision: 5,
      scale: 2,
    }),
    snapshotCurrentUtilization: numeric("snapshot_current_utilization", {
      precision: 5,
      scale: 2,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("assessment_submission_uq").on(
      table.assessmentPeriodId,
      table.raterUserId
    ),
  ]
);

export const assessmentSectionScore = pgTable(
  "assessment_section_score",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    assessmentSubmissionId: text("assessment_submission_id")
      .notNull()
      .references(() => assessmentSubmission.id),
    section: assessmentSectionEnum().notNull(),
    score0_100: numeric("score_0_100", { precision: 5, scale: 2 }),
    notes: text("notes"),
    evidence: jsonb("evidence"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("assessment_section_score_uq").on(
      table.assessmentSubmissionId,
      table.section
    ),
  ]
);

export const assessmentAggregate = pgTable("assessment_aggregate", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  assessmentPeriodId: text("assessment_period_id")
    .notNull()
    .unique()
    .references(() => assessmentPeriod.id),
  attendanceScore: numeric("attendance_score", { precision: 5, scale: 2 }),
  executionScore: numeric("execution_score", { precision: 5, scale: 2 }),
  cultureScore: numeric("culture_score", { precision: 5, scale: 2 }),
  academyScore: numeric("academy_score", { precision: 5, scale: 2 }),
  impactScore: numeric("impact_score", { precision: 5, scale: 2 }),
  jobReadyScore: numeric("job_ready_score", {
    precision: 5,
    scale: 2,
  }).notNull(),
  jobReadyBand: jobReadyBandEnum("job_ready_band").notNull(),
  calculatedAt: timestamp("calculated_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const interventionPlan = pgTable("intervention_plan", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  assessmentPeriodId: text("assessment_period_id")
    .notNull()
    .references(() => assessmentPeriod.id),
  ownerUserId: text("owner_user_id").references(() => user.id),
  interventionType: text("intervention_type").notNull(),
  timeline: text("timeline"),
  successMetric: text("success_metric"),
  status: interventionStatusEnum().default("planned").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const roleWeightConfiguration = pgTable("role_weight_configuration", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  roleType: text("role_type").notNull().unique(),
  weights: jsonb("weights").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const raterWeightConfiguration = pgTable("rater_weight_configuration", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  raterType: text("rater_type").notNull().unique(),
  weight: numeric("weight", { precision: 6, scale: 3 }).notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
