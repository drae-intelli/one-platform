import {
  boolean,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { complianceStatusEnum, interviewStatusEnum } from "./enums";

export const personProfile = pgTable("person_profile", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id),
  fullName: text("full_name").notNull(),
  photoUrl: text("photo_url"),
  engagementType: text("engagement_type"),
  roleTitle: text("role_title"),
  availabilityText: text("availability_text"),
  availabilityHoursPerWeek: numeric("availability_hours_per_week", {
    precision: 5,
    scale: 2,
  }),
  personalEmail: text("personal_email"),
  workEmail: text("work_email"),
  contactNumber: text("contact_number"),
  homeLocation: text("home_location"),
  workLocation: text("work_location"),
  parish: text("parish"),
  dob: date("dob", { mode: "string" }),
  resumeUrl: text("resume_url"),
  fieldOfStudy: text("field_of_study"),
  primaryTechStack: text("primary_tech_stack"),
  gqStatus: text("gq_status"),
  slidewareUrl: text("slideware_url"),
  predictiveIndex: text("predictive_index"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const personEmergencyContact = pgTable("person_emergency_contact", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  relationship: text("relationship").notNull(),
  isPrimary: boolean("is_primary").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const personHealthDisclosure = pgTable("person_health_disclosure", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id),
  foodAllergies: text("food_allergies"),
  dietaryRestrictions: text("dietary_restrictions"),
  medicalConditions: text("medical_conditions"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const personComplianceRecord = pgTable(
  "person_compliance_record",
  {
    id: text("id")
      .$defaultFn(() => crypto.randomUUID())
      .primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    complianceType: text("compliance_type").notNull(),
    status: complianceStatusEnum().notNull(),
    effectiveDate: date("effective_date", { mode: "string" }),
    expiryDate: date("expiry_date", { mode: "string" }),
    evidenceUrl: text("evidence_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("compliance_record_lookup_idx").on(
      table.userId,
      table.complianceType,
      table.status
    ),
  ]
);

export const personInterview = pgTable("person_interview", {
  id: text("id")
    .$defaultFn(() => crypto.randomUUID())
    .primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  interviewerUserId: text("interviewer_user_id").references(() => user.id),
  interviewerName: text("interviewer_name"),
  status: interviewStatusEnum().notNull(),
  feedback: text("feedback"),
  interviewedAt: timestamp("interviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
