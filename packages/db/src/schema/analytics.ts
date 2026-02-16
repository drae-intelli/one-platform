import {
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

export const dashboardView = pgTable(
  "dashboard_view",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    name: text("name").notNull(),
    viewType: text("view_type").notNull(),
    filters: jsonb("filters").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("dashboard_view_uq").on(
      table.userId,
      table.viewType,
      table.name
    ),
  ]
);

export const reportExport = pgTable("report_export", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  generatedByUserId: text("generated_by_user_id")
    .notNull()
    .references(() => user.id),
  exportType: text("export_type").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  filters: jsonb("filters"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
  fileRef: text("file_ref"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
