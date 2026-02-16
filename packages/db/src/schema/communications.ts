import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  announcementPriorityEnum,
  announcementStatusEnum,
  announcementTargetTypeEnum,
} from "./enums";

export const announcement = pgTable("announcement", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  authorUserId: text("author_user_id")
    .notNull()
    .references(() => user.id),
  title: text("title").notNull(),
  body: text("body").notNull(),
  priority: announcementPriorityEnum().default("normal").notNull(),
  status: announcementStatusEnum().default("draft").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const announcementTarget = pgTable(
  "announcement_target",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    announcementId: text("announcement_id")
      .notNull()
      .references(() => announcement.id),
    targetType: announcementTargetTypeEnum("target_type").notNull(),
    targetId: text("target_id").notNull(),
  },
  (table) => [
    uniqueIndex("announcement_target_uq").on(
      table.announcementId,
      table.targetType,
      table.targetId
    ),
  ]
);

export const notification = pgTable(
  "notification",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    eventType: text("event_type").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    message: text("message").notNull(),
    isRead: boolean("is_read").default(false).notNull(),
    inAppDeliveredAt: timestamp("in_app_delivered_at", { withTimezone: true }),
    emailDeliveredAt: timestamp("email_delivered_at", { withTimezone: true }),
    emailDeliveryStatus: text("email_delivery_status"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("notification_user_read_idx").on(
      table.userId,
      table.isRead,
      table.createdAt
    ),
  ]
);

export const notificationTemplate = pgTable("notification_template", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  eventType: text("event_type").notNull().unique(),
  subjectTemplate: text("subject_template").notNull(),
  bodyTemplate: text("body_template").notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
