import {
  date,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  cohortStatusEnum,
  deliveryPodStatusEnum,
  domainStatusEnum,
  memberRoleEnum,
  organizationStatusEnum,
  organizationTypeEnum,
  projectStatusEnum,
} from "./enums";

export const organization = pgTable("organization", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  name: text("name").notNull(),
  type: organizationTypeEnum().notNull(),
  status: organizationStatusEnum().default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const domain = pgTable("domain", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  name: text("name").notNull().unique(),
  status: domainStatusEnum().default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const project = pgTable("project", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id),
  domainId: text("domain_id")
    .notNull()
    .references(() => domain.id),
  name: text("name").notNull(),
  status: projectStatusEnum().default("planned").notNull(),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  description: text("description"),
  externalRef: text("external_ref"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const deliveryPod = pgTable("delivery_pod", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => project.id),
  name: text("name").notNull(),
  status: deliveryPodStatusEnum().default("active").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const deliveryPodMembership = pgTable(
  "delivery_pod_membership",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    deliveryPodId: text("delivery_pod_id")
      .notNull()
      .references(() => deliveryPod.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    memberRole: memberRoleEnum("member_role").default("member").notNull(),
    utilizationPct: numeric("utilization_pct", {
      precision: 5,
      scale: 2,
    }),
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
    uniqueIndex("delivery_pod_membership_uq").on(
      table.deliveryPodId,
      table.userId,
      table.effectiveFrom
    ),
  ]
);

export const cohort = pgTable("cohort", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  name: text("name").notNull(),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  status: cohortStatusEnum().default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const cohortMembership = pgTable(
  "cohort_membership",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    cohortId: text("cohort_id")
      .notNull()
      .references(() => cohort.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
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
    uniqueIndex("cohort_membership_uq").on(
      table.cohortId,
      table.userId,
      table.effectiveFrom
    ),
  ]
);
