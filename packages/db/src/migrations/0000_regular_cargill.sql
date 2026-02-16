CREATE TYPE "public"."announcement_priority" AS ENUM('normal', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."announcement_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."announcement_target_type" AS ENUM('organization', 'domain', 'project', 'delivery_pod', 'cohort');--> statement-breakpoint
CREATE TYPE "public"."assessment_rater_type" AS ENUM('team_lead', 'coach', 'peer', 'cross_functional', 'self', 'client_stakeholder');--> statement-breakpoint
CREATE TYPE "public"."assessment_section" AS ENUM('attendance', 'execution', 'culture', 'academy', 'impact', 'risk_support', 'development_plan', 'overall_notes');--> statement-breakpoint
CREATE TYPE "public"."assessment_submission_state" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "public"."cohort_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."compliance_status" AS ENUM('not_required', 'required', 'in_progress', 'complete', 'expired', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."delivery_pod_status" AS ENUM('active', 'inactive', 'archived');--> statement-breakpoint
CREATE TYPE "public"."domain_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."gq_attempt_status" AS ENUM('not_started', 'in_progress', 'completed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."intervention_status" AS ENUM('planned', 'in_progress', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."interview_status" AS ENUM('scheduled', 'completed', 'feedback_pending', 'recommended', 'not_recommended', 'on_hold', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."invoice_approval_action" AS ENUM('approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('draft', 'submitted', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."job_ready_band" AS ENUM('ready_now', 'near_ready', 'developing', 'not_ready');--> statement-breakpoint
CREATE TYPE "public"."learning_assignment_scope_type" AS ENUM('content', 'module');--> statement-breakpoint
CREATE TYPE "public"."learning_assignment_target_type" AS ENUM('user', 'delivery_pod', 'cohort', 'project');--> statement-breakpoint
CREATE TYPE "public"."learning_completion_status" AS ENUM('not_started', 'in_progress', 'completed');--> statement-breakpoint
CREATE TYPE "public"."learning_content_program" AS ENUM('academy', 'client_delivery', 'internal_delivery', 'ops_resources');--> statement-breakpoint
CREATE TYPE "public"."learning_content_status" AS ENUM('draft', 'active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."learning_module_content_type" AS ENUM('link', 'document', 'video');--> statement-breakpoint
CREATE TYPE "public"."learning_module_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('member', 'lead');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."organization_type" AS ENUM('internal', 'client', 'partner');--> statement-breakpoint
CREATE TYPE "public"."permission_level" AS ENUM('none', 'view', 'create', 'edit', 'approve', 'admin');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('planned', 'active', 'paused', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."scope_type" AS ENUM('self', 'organization', 'domain', 'project', 'delivery_pod', 'cohort');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'inactive', 'archived');--> statement-breakpoint
CREATE TABLE "dashboard_view" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"view_type" text NOT NULL,
	"filters" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_export" (
	"id" text PRIMARY KEY NOT NULL,
	"generated_by_user_id" text NOT NULL,
	"export_type" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"filters" jsonb,
	"generated_at" timestamp with time zone NOT NULL,
	"file_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_aggregate" (
	"id" text PRIMARY KEY NOT NULL,
	"assessment_period_id" text NOT NULL,
	"attendance_score" numeric(5, 2),
	"execution_score" numeric(5, 2),
	"culture_score" numeric(5, 2),
	"academy_score" numeric(5, 2),
	"impact_score" numeric(5, 2),
	"job_ready_score" numeric(5, 2) NOT NULL,
	"job_ready_band" "job_ready_band" NOT NULL,
	"calculated_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_aggregate_assessment_period_id_unique" UNIQUE("assessment_period_id")
);
--> statement-breakpoint
CREATE TABLE "assessment_period" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"period_year" integer NOT NULL,
	"period_month" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_section_score" (
	"id" text PRIMARY KEY NOT NULL,
	"assessment_submission_id" text NOT NULL,
	"section" "assessment_section" NOT NULL,
	"score_0_100" numeric(5, 2),
	"notes" text,
	"evidence" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_submission" (
	"id" text PRIMARY KEY NOT NULL,
	"assessment_period_id" text NOT NULL,
	"rater_user_id" text NOT NULL,
	"rater_type" "assessment_rater_type" NOT NULL,
	"state" "assessment_submission_state" DEFAULT 'draft' NOT NULL,
	"last_saved_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"snapshot_role_type" text NOT NULL,
	"snapshot_level" text,
	"snapshot_domain_ids" text[],
	"snapshot_project_ids" text[],
	"snapshot_delivery_pod_ids" text[],
	"snapshot_cohort_id" text,
	"snapshot_team_lead_id" text,
	"snapshot_coach_ids" text[],
	"snapshot_work_mode" text,
	"snapshot_utilization_target" numeric(5, 2),
	"snapshot_current_utilization" numeric(5, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intervention_plan" (
	"id" text PRIMARY KEY NOT NULL,
	"assessment_period_id" text NOT NULL,
	"owner_user_id" text,
	"intervention_type" text NOT NULL,
	"timeline" text,
	"success_metric" text,
	"status" "intervention_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rater_weight_configuration" (
	"id" text PRIMARY KEY NOT NULL,
	"rater_type" text NOT NULL,
	"weight" numeric(6, 3) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rater_weight_configuration_rater_type_unique" UNIQUE("rater_type")
);
--> statement-breakpoint
CREATE TABLE "role_weight_configuration" (
	"id" text PRIMARY KEY NOT NULL,
	"role_type" text NOT NULL,
	"weights" jsonb NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_weight_configuration_role_type_unique" UNIQUE("role_type")
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"default_domain_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "announcement" (
	"id" text PRIMARY KEY NOT NULL,
	"author_user_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"priority" "announcement_priority" DEFAULT 'normal' NOT NULL,
	"status" "announcement_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "announcement_target" (
	"id" text PRIMARY KEY NOT NULL,
	"announcement_id" text NOT NULL,
	"target_type" "announcement_target_type" NOT NULL,
	"target_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"event_type" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"in_app_delivered_at" timestamp with time zone,
	"email_delivered_at" timestamp with time zone,
	"email_delivery_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_template" (
	"id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"subject_template" text NOT NULL,
	"body_template" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_template_event_type_unique" UNIQUE("event_type")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_user_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"metadata" jsonb
);
--> statement-breakpoint
CREATE TABLE "permission_assignment" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"functional_area" text NOT NULL,
	"level" "permission_level" NOT NULL,
	"scope_type" "scope_type" NOT NULL,
	"scope_id" text,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reporting_relationship" (
	"id" text PRIMARY KEY NOT NULL,
	"manager_user_id" text NOT NULL,
	"report_user_id" text NOT NULL,
	"relationship_type" text NOT NULL,
	"purpose" text,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gq_attempt" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"gq_offering_id" text NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" "gq_attempt_status" DEFAULT 'not_started' NOT NULL,
	"score_0_100" numeric(5, 2),
	"taken_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"evidence_url" text,
	"source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gq_offering" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"description" text,
	"is_active" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gq_offering_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"project_id" text NOT NULL,
	"delivery_pod_id" text,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"units" numeric(10, 2) NOT NULL,
	"unit_type" text NOT NULL,
	"notes" text,
	"attachment_urls" text[],
	"status" "invoice_status" DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_approval" (
	"id" text PRIMARY KEY NOT NULL,
	"invoice_id" text NOT NULL,
	"approver_user_id" text NOT NULL,
	"action" "invoice_approval_action" NOT NULL,
	"comment" text,
	"acted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_assignment" (
	"id" text PRIMARY KEY NOT NULL,
	"target_type" "learning_assignment_target_type" NOT NULL,
	"target_id" text NOT NULL,
	"scope_type" "learning_assignment_scope_type" NOT NULL,
	"learning_content_id" text,
	"learning_module_id" text,
	"is_required" boolean NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"due_date" date,
	"assignment_source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_completion" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"learning_module_id" text NOT NULL,
	"marked_by_user_id" text,
	"status" "learning_completion_status" DEFAULT 'not_started' NOT NULL,
	"completed_at" timestamp with time zone,
	"override_flag" boolean DEFAULT false NOT NULL,
	"override_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_content" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"program" "learning_content_program" NOT NULL,
	"status" "learning_content_status" DEFAULT 'draft' NOT NULL,
	"organization_id" text,
	"domain_id" text,
	"role_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "learning_module" (
	"id" text PRIMARY KEY NOT NULL,
	"learning_content_id" text NOT NULL,
	"title" text NOT NULL,
	"content_type" "learning_module_content_type" NOT NULL,
	"url" text NOT NULL,
	"estimated_minutes" integer,
	"sort_order" integer NOT NULL,
	"is_required_default" boolean NOT NULL,
	"status" "learning_module_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "person_compliance_record" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"compliance_type" text NOT NULL,
	"status" "compliance_status" NOT NULL,
	"effective_date" date,
	"expiry_date" date,
	"evidence_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_emergency_contact" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"relationship" text NOT NULL,
	"is_primary" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_health_disclosure" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"food_allergies" text,
	"dietary_restrictions" text,
	"medical_conditions" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_health_disclosure_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "person_interview" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"interviewer_user_id" text,
	"interviewer_name" text,
	"status" "interview_status" NOT NULL,
	"feedback" text,
	"interviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"photo_url" text,
	"engagement_type" text,
	"role_title" text,
	"availability_text" text,
	"availability_hours_per_week" numeric(5, 2),
	"personal_email" text,
	"work_email" text,
	"contact_number" text,
	"home_location" text,
	"work_location" text,
	"parish" text,
	"dob" date,
	"resume_url" text,
	"field_of_study" text,
	"primary_tech_stack" text,
	"gq_status" text,
	"slideware_url" text,
	"predictive_index" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_profile_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "cohort" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"start_date" date,
	"end_date" date,
	"status" "cohort_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "cohort_membership" (
	"id" text PRIMARY KEY NOT NULL,
	"cohort_id" text NOT NULL,
	"user_id" text NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_pod" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"name" text NOT NULL,
	"status" "delivery_pod_status" DEFAULT 'active' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "delivery_pod_membership" (
	"id" text PRIMARY KEY NOT NULL,
	"delivery_pod_id" text NOT NULL,
	"user_id" text NOT NULL,
	"member_role" "member_role" DEFAULT 'member' NOT NULL,
	"utilization_pct" numeric(5, 2),
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "domain" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"status" "domain_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "domain_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" "organization_type" NOT NULL,
	"status" "organization_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"domain_id" text NOT NULL,
	"name" text NOT NULL,
	"status" "project_status" DEFAULT 'planned' NOT NULL,
	"start_date" date,
	"end_date" date,
	"description" text,
	"external_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "dashboard_view" ADD CONSTRAINT "dashboard_view_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_export" ADD CONSTRAINT "report_export_generated_by_user_id_user_id_fk" FOREIGN KEY ("generated_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_aggregate" ADD CONSTRAINT "assessment_aggregate_assessment_period_id_assessment_period_id_fk" FOREIGN KEY ("assessment_period_id") REFERENCES "public"."assessment_period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_period" ADD CONSTRAINT "assessment_period_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_section_score" ADD CONSTRAINT "assessment_section_score_assessment_submission_id_assessment_submission_id_fk" FOREIGN KEY ("assessment_submission_id") REFERENCES "public"."assessment_submission"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_submission" ADD CONSTRAINT "assessment_submission_assessment_period_id_assessment_period_id_fk" FOREIGN KEY ("assessment_period_id") REFERENCES "public"."assessment_period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_submission" ADD CONSTRAINT "assessment_submission_rater_user_id_user_id_fk" FOREIGN KEY ("rater_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intervention_plan" ADD CONSTRAINT "intervention_plan_assessment_period_id_assessment_period_id_fk" FOREIGN KEY ("assessment_period_id") REFERENCES "public"."assessment_period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intervention_plan" ADD CONSTRAINT "intervention_plan_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement" ADD CONSTRAINT "announcement_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_target" ADD CONSTRAINT "announcement_target_announcement_id_announcement_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcement"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permission_assignment" ADD CONSTRAINT "permission_assignment_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reporting_relationship" ADD CONSTRAINT "reporting_relationship_manager_user_id_user_id_fk" FOREIGN KEY ("manager_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reporting_relationship" ADD CONSTRAINT "reporting_relationship_report_user_id_user_id_fk" FOREIGN KEY ("report_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gq_attempt" ADD CONSTRAINT "gq_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gq_attempt" ADD CONSTRAINT "gq_attempt_gq_offering_id_gq_offering_id_fk" FOREIGN KEY ("gq_offering_id") REFERENCES "public"."gq_offering"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_delivery_pod_id_delivery_pod_id_fk" FOREIGN KEY ("delivery_pod_id") REFERENCES "public"."delivery_pod"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_approval" ADD CONSTRAINT "invoice_approval_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_approval" ADD CONSTRAINT "invoice_approval_approver_user_id_user_id_fk" FOREIGN KEY ("approver_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_assignment" ADD CONSTRAINT "learning_assignment_learning_content_id_learning_content_id_fk" FOREIGN KEY ("learning_content_id") REFERENCES "public"."learning_content"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_assignment" ADD CONSTRAINT "learning_assignment_learning_module_id_learning_module_id_fk" FOREIGN KEY ("learning_module_id") REFERENCES "public"."learning_module"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_completion" ADD CONSTRAINT "learning_completion_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_completion" ADD CONSTRAINT "learning_completion_learning_module_id_learning_module_id_fk" FOREIGN KEY ("learning_module_id") REFERENCES "public"."learning_module"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_completion" ADD CONSTRAINT "learning_completion_marked_by_user_id_user_id_fk" FOREIGN KEY ("marked_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_content" ADD CONSTRAINT "learning_content_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_content" ADD CONSTRAINT "learning_content_domain_id_domain_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domain"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_module" ADD CONSTRAINT "learning_module_learning_content_id_learning_content_id_fk" FOREIGN KEY ("learning_content_id") REFERENCES "public"."learning_content"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_compliance_record" ADD CONSTRAINT "person_compliance_record_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_emergency_contact" ADD CONSTRAINT "person_emergency_contact_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_health_disclosure" ADD CONSTRAINT "person_health_disclosure_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_interview" ADD CONSTRAINT "person_interview_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_interview" ADD CONSTRAINT "person_interview_interviewer_user_id_user_id_fk" FOREIGN KEY ("interviewer_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_profile" ADD CONSTRAINT "person_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_membership" ADD CONSTRAINT "cohort_membership_cohort_id_cohort_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohort"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_membership" ADD CONSTRAINT "cohort_membership_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_pod" ADD CONSTRAINT "delivery_pod_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_pod_membership" ADD CONSTRAINT "delivery_pod_membership_delivery_pod_id_delivery_pod_id_fk" FOREIGN KEY ("delivery_pod_id") REFERENCES "public"."delivery_pod"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_pod_membership" ADD CONSTRAINT "delivery_pod_membership_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_domain_id_domain_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domain"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dashboard_view_uq" ON "dashboard_view" USING btree ("user_id","view_type","name");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_period_uq" ON "assessment_period" USING btree ("user_id","period_year","period_month");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_section_score_uq" ON "assessment_section_score" USING btree ("assessment_submission_id","section");--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_submission_uq" ON "assessment_submission" USING btree ("assessment_period_id","rater_user_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "announcement_target_uq" ON "announcement_target" USING btree ("announcement_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "notification_user_read_idx" ON "notification" USING btree ("user_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_entity_idx" ON "audit_log" USING btree ("entity_type","entity_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "perm_assign_lookup_idx" ON "permission_assignment" USING btree ("user_id","functional_area","level","scope_type","scope_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gq_attempt_uq" ON "gq_attempt" USING btree ("user_id","gq_offering_id","attempt_number");--> statement-breakpoint
CREATE INDEX "invoice_approval_lookup_idx" ON "invoice_approval" USING btree ("invoice_id","acted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_completion_uq" ON "learning_completion" USING btree ("user_id","learning_module_id");--> statement-breakpoint
CREATE INDEX "compliance_record_lookup_idx" ON "person_compliance_record" USING btree ("user_id","compliance_type","status");--> statement-breakpoint
CREATE UNIQUE INDEX "cohort_membership_uq" ON "cohort_membership" USING btree ("cohort_id","user_id","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_pod_membership_uq" ON "delivery_pod_membership" USING btree ("delivery_pod_id","user_id","effective_from");