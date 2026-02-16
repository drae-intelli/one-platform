import {
  boolean,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { gqAttemptStatusEnum } from "./enums";

export const gqOffering = pgTable("gq_offering", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  name: text("name").notNull().unique(),
  category: text("category"),
  description: text("description"),
  isActive: boolean("is_active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const gqAttempt = pgTable(
  "gq_attempt",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    gqOfferingId: text("gq_offering_id")
      .notNull()
      .references(() => gqOffering.id),
    attemptNumber: integer("attempt_number").notNull(),
    status: gqAttemptStatusEnum().default("not_started").notNull(),
    score0_100: numeric("score_0_100", { precision: 5, scale: 2 }),
    takenAt: timestamp("taken_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    evidenceUrl: text("evidence_url"),
    source: text("source"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("gq_attempt_uq").on(
      table.userId,
      table.gqOfferingId,
      table.attemptNumber
    ),
  ]
);
