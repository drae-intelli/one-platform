import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { invoiceApprovalActionEnum, invoiceStatusEnum } from "./enums";
import { deliveryPod, organization, project } from "./structure";

export const invoice = pgTable("invoice", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id),
  projectId: text("project_id")
    .notNull()
    .references(() => project.id),
  deliveryPodId: text("delivery_pod_id").references(() => deliveryPod.id),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  units: numeric("units", { precision: 10, scale: 2 }).notNull(),
  unitType: text("unit_type").notNull(),
  notes: text("notes"),
  attachmentUrls: text("attachment_urls").array(),
  status: invoiceStatusEnum().default("draft").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const invoiceApproval = pgTable(
  "invoice_approval",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => invoice.id),
    approverUserId: text("approver_user_id")
      .notNull()
      .references(() => user.id),
    action: invoiceApprovalActionEnum().notNull(),
    comment: text("comment"),
    actedAt: timestamp("acted_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("invoice_approval_lookup_idx").on(table.invoiceId, table.actedAt),
  ]
);
