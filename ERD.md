# Intellibus Platform — ERD (Canonical)
Version: v1.0 (Draft)
Last Updated: 2026-02-16

This document defines the canonical Entity Relationship Design (ERD) for the Intellibus Platform backend.  
It includes entities, primary keys, foreign keys, core constraints, and relationship notes.

---

## 0. Conventions

- **PK** = Primary Key  
- **FK** = Foreign Key  
- **UQ** = Unique Constraint  
- **NN** = Not Null  
- All IDs are `uuid` unless specified.
- All timestamp fields use `timestamptz`.

---

## 1. Identity & Governance

### 1.1 `user`
**Purpose:** Core identity entity for authentication and system association.

**Fields**
- `id` (uuid, PK)
- `email` (text, NN, UQ)
- `display_name` (text, NN)
- `status` (enum: `active|inactive|archived`, NN)
- `default_domain_id` (uuid, FK → `domain.id`, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Relationships**
- `user` 1—N `permission_assignment`
- `user` 1—N `audit_log` (actor)
- `user` 1—1 `person_profile`
- `user` 1—N `delivery_pod_membership`
- `user` 1—N `cohort_membership`
- `user` 1—N `gq_attempt`
- `user` 1—N `learning_completion`
- `user` 1—N `assessment_period`
- `user` 1—N `assessment_submission` (rater)
- `user` 1—N `invoice`
- `user` 1—N `invoice_approval` (approver)
- `user` 1—N `announcement` (author)
- `user` 1—N `notification`
- `user` 1—N `dashboard_view`
- `user` 1—N `report_export`

---

### 1.2 `permission_assignment`
**Purpose:** Function-based access control.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `functional_area` (text, NN)
- `level` (enum: `none|view|create|edit|approve|admin`, NN)
- `scope_type` (enum: `self|organization|domain|project|delivery_pod|cohort`, NN)
- `scope_id` (uuid, nullable; required unless `scope_type=self`)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended index: `(user_id, functional_area, level, scope_type, scope_id)`
- Application rule: if `scope_type=self` then `scope_id IS NULL`

---

### 1.3 `reporting_relationship`
**Purpose:** Matrix reporting/oversight relationships (incl. invoice approver routing).

**Fields**
- `id` (uuid, PK)
- `manager_user_id` (uuid, FK → `user.id`, NN)
- `report_user_id` (uuid, FK → `user.id`, NN)
- `relationship_type` (text, NN)  
  Examples: `team_lead|coach|invoice_approver|manager`
- `purpose` (text, nullable)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended: prevent duplicates for active windows (application or exclusion constraint)

---

### 1.4 `audit_log`
**Purpose:** Immutable audit events.

**Fields**
- `id` (uuid, PK)
- `actor_user_id` (uuid, FK → `user.id`, nullable)
- `action` (text, NN)
- `entity_type` (text, NN)
- `entity_id` (uuid, NN)
- `occurred_at` (timestamptz, NN)
- `old_value` (jsonb, nullable)
- `new_value` (jsonb, nullable)
- `metadata` (jsonb, nullable)

**Indexes**
- `(entity_type, entity_id, occurred_at)`
- `(actor_user_id, occurred_at)`

---

## 2. Organization Structure & Delivery

### 2.1 `organization`
**Purpose:** Represents internal org and all clients (unified entity).

**Fields**
- `id` (uuid, PK)
- `name` (text, NN)
- `type` (enum: `internal|client|partner`, NN)
- `status` (enum: `active|archived`, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `organization` 1—N `project`
- `organization` 1—N `invoice`
- `organization` 1—N `learning_content` (optional association)

---

### 2.2 `domain`
**Purpose:** Top-level operational grouping (extensible).

**Fields**
- `id` (uuid, PK)
- `name` (text, NN, UQ)
- `status` (enum: `active|archived`, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `domain` 1—N `project`
- `domain` 1—N `learning_content` (optional association)

---

### 2.3 `project`
**Purpose:** Unit of execution under an organization + domain.

**Fields**
- `id` (uuid, PK)
- `organization_id` (uuid, FK → `organization.id`, NN)
- `domain_id` (uuid, FK → `domain.id`, NN)
- `name` (text, NN)
- `status` (enum: `planned|active|paused|completed|archived`, NN)
- `start_date` (date, nullable)
- `end_date` (date, nullable)
- `description` (text, nullable)
- `external_ref` (text, nullable)  *(e.g., Linear URL/ID)*
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `project` 1—N `delivery_pod`
- `project` 1—N `invoice`
- `project` 1—N `learning_assignment` (as target)
- `project` N—1 `organization`
- `project` N—1 `domain`

---

### 2.4 `delivery_pod`
**Purpose:** Project-scoped team/squad.

**Fields**
- `id` (uuid, PK)
- `project_id` (uuid, FK → `project.id`, NN)
- `name` (text, NN)
- `status` (enum: `active|inactive|archived`, NN)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `delivery_pod` 1—N `delivery_pod_membership`
- `delivery_pod` 1—N `invoice` (optional)
- `delivery_pod` 1—N `learning_assignment` (as target)

---

### 2.5 `delivery_pod_membership`
**Purpose:** Time-aware user membership in pods.

**Fields**
- `id` (uuid, PK)
- `delivery_pod_id` (uuid, FK → `delivery_pod.id`, NN)
- `user_id` (uuid, FK → `user.id`, NN)
- `member_role` (enum: `member|lead`, NN)
- `utilization_pct` (numeric(5,2), nullable)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(delivery_pod_id, user_id, effective_from)`
- Recommended rule: prevent overlapping effective ranges per `(delivery_pod_id, user_id)`

---

### 2.6 `cohort`
**Purpose:** Academy cohort grouping.

**Fields**
- `id` (uuid, PK)
- `name` (text, NN)
- `start_date` (date, nullable)
- `end_date` (date, nullable)
- `status` (enum: `active|archived`, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `cohort` 1—N `cohort_membership`
- `cohort` 1—N `learning_assignment` (as target)

---

### 2.7 `cohort_membership`
**Purpose:** Time-aware user membership in cohorts.

**Fields**
- `id` (uuid, PK)
- `cohort_id` (uuid, FK → `cohort.id`, NN)
- `user_id` (uuid, FK → `user.id`, NN)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(cohort_id, user_id, effective_from)`
- Recommended rule: prevent overlapping effective ranges per `(cohort_id, user_id)`

---

## 3. People & Compliance

### 3.1 `person_profile`
**Purpose:** Extended profile data (non-auth).

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN, UQ)
- `full_name` (text, NN)
- `photo_url` (text, nullable)

- `engagement_type` (text, nullable)
- `role_title` (text, nullable)
- `availability_text` (text, nullable)
- `availability_hours_per_week` (numeric(5,2), nullable)

- `personal_email` (text, nullable)
- `work_email` (text, nullable)
- `contact_number` (text, nullable)

- `home_location` (text, nullable)
- `work_location` (text, nullable)
- `parish` (text, nullable)

- `dob` (date, nullable)

- `resume_url` (text, nullable)
- `field_of_study` (text, nullable)
- `primary_tech_stack` (text, nullable)

- `gq_status` (text, nullable) *(optional derived label)*
- `slideware_url` (text, nullable)
- `predictive_index` (text, nullable)

- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 3.2 `person_emergency_contact`
**Purpose:** Emergency contacts.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `name` (text, NN)
- `phone` (text, NN)
- `relationship` (text, NN)
- `is_primary` (boolean, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 3.3 `person_health_disclosure`
**Purpose:** Restricted health disclosures.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN, UQ)
- `food_allergies` (text, nullable)
- `dietary_restrictions` (text, nullable)
- `medical_conditions` (text, nullable)
- `updated_at` (timestamptz, NN)

---

### 3.4 `person_compliance_record`
**Purpose:** Compliance tracking.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `compliance_type` (text, NN)  
  Examples: `drug_test|nda|work_order_signed|background_check|csa|wben`
- `status` (enum: `not_required|required|in_progress|complete|expired|rejected`, NN)
- `effective_date` (date, nullable)
- `expiry_date` (date, nullable)
- `evidence_url` (text, nullable)
- `notes` (text, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended index: `(user_id, compliance_type, status)`

---

### 3.5 `person_interview`
**Purpose:** Interview records and pipeline state.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `interviewer_user_id` (uuid, FK → `user.id`, nullable)
- `interviewer_name` (text, nullable)
- `status` (enum: `scheduled|completed|feedback_pending|recommended|not_recommended|on_hold|cancelled`, NN)
- `feedback` (text, nullable)
- `interviewed_at` (timestamptz, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

## 4. GQ Testing (Objective Skill)

### 4.1 `gq_offering`
**Purpose:** GQ test catalog.

**Fields**
- `id` (uuid, PK)
- `name` (text, NN, UQ)
- `category` (text, nullable)
- `description` (text, nullable)
- `is_active` (boolean, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 4.2 `gq_attempt`
**Purpose:** User attempts per GQ offering.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `gq_offering_id` (uuid, FK → `gq_offering.id`, NN)
- `attempt_number` (int, NN)
- `status` (enum: `not_started|in_progress|completed|expired`, NN)
- `score_0_100` (numeric(5,2), nullable)
- `taken_at` (timestamptz, nullable)
- `expires_at` (timestamptz, nullable)
- `evidence_url` (text, nullable)
- `source` (text, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(user_id, gq_offering_id, attempt_number)`

---

## 5. Learning Hub

### 5.1 `learning_content`
**Purpose:** Training program/container.

**Fields**
- `id` (uuid, PK)
- `title` (text, NN)
- `description` (text, nullable)
- `program` (enum: `academy|client_delivery|internal_delivery|ops_resources`, NN)
- `status` (enum: `draft|active|archived`, NN)
- `organization_id` (uuid, FK → `organization.id`, nullable)
- `domain_id` (uuid, FK → `domain.id`, nullable)
- `role_type` (text, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

**Relationships**
- `learning_content` 1—N `learning_module`

---

### 5.2 `learning_module`
**Purpose:** Single learning unit (link/doc/video).

**Fields**
- `id` (uuid, PK)
- `learning_content_id` (uuid, FK → `learning_content.id`, NN)
- `title` (text, NN)
- `content_type` (enum: `link|document|video`, NN)
- `url` (text, NN)
- `estimated_minutes` (int, nullable)
- `sort_order` (int, NN)
- `is_required_default` (boolean, NN)
- `status` (enum: `active|archived`, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

---

### 5.3 `learning_assignment`
**Purpose:** Assign content/module to target entities.

**Fields**
- `id` (uuid, PK)
- `target_type` (enum: `user|delivery_pod|cohort|project`, NN)
- `target_id` (uuid, NN)
- `scope_type` (enum: `content|module`, NN)
- `learning_content_id` (uuid, FK → `learning_content.id`, nullable)
- `learning_module_id` (uuid, FK → `learning_module.id`, nullable)
- `is_required` (boolean, NN)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `due_date` (date, nullable)
- `assignment_source` (text, NN) *(e.g., manual|program|project_based)*
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Rule: if `scope_type=content` then `learning_content_id NN` and `learning_module_id NULL`
- Rule: if `scope_type=module` then `learning_module_id NN` and `learning_content_id NULL`

---

### 5.4 `learning_completion`
**Purpose:** Per-user completion tracking.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `learning_module_id` (uuid, FK → `learning_module.id`, NN)
- `marked_by_user_id` (uuid, FK → `user.id`, nullable) *(null indicates self)*
- `status` (enum: `not_started|in_progress|completed`, NN)
- `completed_at` (timestamptz, nullable)
- `override_flag` (boolean, NN)
- `override_reason` (text, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(user_id, learning_module_id)`

---

## 6. 360 Assessments

### 6.1 `assessment_period`
**Purpose:** Monthly assessment cycle per user.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `period_year` (int, NN)
- `period_month` (int, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- UQ: `(user_id, period_year, period_month)`

---

### 6.2 `assessment_submission`
**Purpose:** Form submission per rater per period.

**Fields**
- `id` (uuid, PK)
- `assessment_period_id` (uuid, FK → `assessment_period.id`, NN)
- `rater_user_id` (uuid, FK → `user.id`, NN)
- `rater_type` (enum: `team_lead|coach|peer|cross_functional|self|client_stakeholder`, NN)
- `state` (enum: `draft|submitted`, NN)
- `last_saved_at` (timestamptz, nullable)
- `submitted_at` (timestamptz, nullable)

- Snapshot fields (captured at submission time):
  - `snapshot_role_type` (text, NN)
  - `snapshot_level` (text, nullable)
  - `snapshot_domain_ids` (uuid[], nullable)
  - `snapshot_project_ids` (uuid[], nullable)
  - `snapshot_delivery_pod_ids` (uuid[], nullable)
  - `snapshot_cohort_id` (uuid, nullable)
  - `snapshot_team_lead_id` (uuid, nullable)
  - `snapshot_coach_ids` (uuid[], nullable)
  - `snapshot_work_mode` (text, nullable)
  - `snapshot_utilization_target` (numeric(5,2), nullable)
  - `snapshot_current_utilization` (numeric(5,2), nullable)

- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- UQ: `(assessment_period_id, rater_user_id)` *(one submission per rater per period)*

---

### 6.3 `assessment_section_score`
**Purpose:** Section-level scoring and notes for a submission.

**Fields**
- `id` (uuid, PK)
- `assessment_submission_id` (uuid, FK → `assessment_submission.id`, NN)
- `section` (enum: `attendance|execution|culture|academy|impact|risk_support|development_plan|overall_notes`, NN)
- `score_0_100` (numeric(5,2), nullable)
- `notes` (text, nullable)
- `evidence` (jsonb, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(assessment_submission_id, section)`

---

### 6.4 `assessment_aggregate`
**Purpose:** Computed aggregate outcome for a period.

**Fields**
- `id` (uuid, PK)
- `assessment_period_id` (uuid, FK → `assessment_period.id`, NN, UQ)
- `attendance_score` (numeric(5,2), nullable)
- `execution_score` (numeric(5,2), nullable)
- `culture_score` (numeric(5,2), nullable)
- `academy_score` (numeric(5,2), nullable)
- `impact_score` (numeric(5,2), nullable)
- `job_ready_score` (numeric(5,2), NN)
- `job_ready_band` (enum: `ready_now|near_ready|developing|not_ready`, NN)
- `calculated_at` (timestamptz, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 6.5 `intervention_plan`
**Purpose:** Development/support actions derived from assessment.

**Fields**
- `id` (uuid, PK)
- `assessment_period_id` (uuid, FK → `assessment_period.id`, NN)
- `owner_user_id` (uuid, FK → `user.id`, nullable)
- `intervention_type` (text, NN)
- `timeline` (text, nullable)
- `success_metric` (text, nullable)
- `status` (enum: `planned|in_progress|completed|cancelled`, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 6.6 `role_weight_configuration`
**Purpose:** Role-type weighting model for job-ready scoring.

**Fields**
- `id` (uuid, PK)
- `role_type` (text, NN, UQ) *(e.g., software_engineer|intern|academy_student)*
- `weights` (jsonb, NN)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `updated_at` (timestamptz, NN)

---

### 6.7 `rater_weight_configuration`
**Purpose:** Rater-type weighting for aggregation.

**Fields**
- `id` (uuid, PK)
- `rater_type` (text, NN, UQ)
- `weight` (numeric(6,3), NN)
- `effective_from` (date, NN)
- `effective_to` (date, nullable)
- `updated_at` (timestamptz, NN)

---

## 7. Invoicing

### 7.1 `invoice`
**Purpose:** Work submission for internal billing approval.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `organization_id` (uuid, FK → `organization.id`, NN)
- `project_id` (uuid, FK → `project.id`, NN)
- `delivery_pod_id` (uuid, FK → `delivery_pod.id`, nullable)
- `period_start` (date, NN)
- `period_end` (date, NN)
- `units` (numeric(10,2), NN)
- `unit_type` (text, NN) *(e.g., hours)*
- `notes` (text, nullable)
- `attachment_urls` (text[], nullable)
- `status` (enum: `draft|submitted|approved|rejected`, NN)
- `submitted_at` (timestamptz, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

---

### 7.2 `invoice_approval`
**Purpose:** Approval actions for invoices.

**Fields**
- `id` (uuid, PK)
- `invoice_id` (uuid, FK → `invoice.id`, NN)
- `approver_user_id` (uuid, FK → `user.id`, NN)
- `action` (enum: `approved|rejected`, NN)
- `comment` (text, nullable)
- `acted_at` (timestamptz, NN)

**Constraints**
- Recommended index: `(invoice_id, acted_at)`

---

## 8. Communications

### 8.1 `announcement`
**Purpose:** Broadcast message entity.

**Fields**
- `id` (uuid, PK)
- `author_user_id` (uuid, FK → `user.id`, NN)
- `title` (text, NN)
- `body` (text, NN)
- `priority` (enum: `normal|high|critical`, NN)
- `status` (enum: `draft|published|archived`, NN)
- `published_at` (timestamptz, nullable)
- `expires_at` (timestamptz, nullable)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)
- `archived_at` (timestamptz, nullable)

---

### 8.2 `announcement_target`
**Purpose:** Targeting rules for announcements.

**Fields**
- `id` (uuid, PK)
- `announcement_id` (uuid, FK → `announcement.id`, NN)
- `target_type` (enum: `organization|domain|project|delivery_pod|cohort`, NN)
- `target_id` (uuid, NN)

**Constraints**
- Recommended UQ: `(announcement_id, target_type, target_id)`

---

### 8.3 `notification`
**Purpose:** Per-user event notification (in-app + email delivery tracking).

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `event_type` (text, NN)
- `entity_type` (text, nullable)
- `entity_id` (uuid, nullable)
- `message` (text, NN)
- `is_read` (boolean, NN)
- `in_app_delivered_at` (timestamptz, nullable)
- `email_delivered_at` (timestamptz, nullable)
- `email_delivery_status` (text, nullable)
- `created_at` (timestamptz, NN)

**Indexes**
- `(user_id, is_read, created_at)`

---

### 8.4 `notification_template`
**Purpose:** Reusable templates for email notifications.

**Fields**
- `id` (uuid, PK)
- `event_type` (text, NN, UQ)
- `subject_template` (text, NN)
- `body_template` (text, NN)
- `is_enabled` (boolean, NN)
- `updated_at` (timestamptz, NN)

---

## 9. Analytics & Reporting

### 9.1 `dashboard_view`
**Purpose:** User-saved dashboard filter configurations.

**Fields**
- `id` (uuid, PK)
- `user_id` (uuid, FK → `user.id`, NN)
- `name` (text, NN)
- `view_type` (text, NN) *(dataset discriminator; e.g., assessment_360, invoicing, learning_progress)*
- `filters` (jsonb, NN)
- `created_at` (timestamptz, NN)
- `updated_at` (timestamptz, NN)

**Constraints**
- Recommended UQ: `(user_id, view_type, name)`

---

### 9.2 `report_export`
**Purpose:** Export generation tracking (e.g., PDF).

**Fields**
- `id` (uuid, PK)
- `generated_by_user_id` (uuid, FK → `user.id`, NN)
- `export_type` (text, NN)
- `entity_type` (text, nullable)
- `entity_id` (uuid, nullable)
- `filters` (jsonb, nullable)
- `generated_at` (timestamptz, NN)
- `file_ref` (text, nullable)
- `created_at` (timestamptz, NN)

---

## 10. Relationship Summary (High-Level)

- `organization` 1—N `project`
- `domain` 1—N `project`
- `project` 1—N `delivery_pod`
- `delivery_pod` 1—N `delivery_pod_membership`
- `cohort` 1—N `cohort_membership`

- `user` 1—1 `person_profile`
- `user` 1—N `person_compliance_record`
- `user` 1—N `person_interview`
- `user` 1—N `gq_attempt`

- `learning_content` 1—N `learning_module`
- `learning_assignment` targets: `user|project|delivery_pod|cohort`
- `learning_completion` links: `user` ↔ `learning_module`

- `assessment_period` UQ per `(user_id, year, month)`
- `assessment_submission` UQ per `(period_id, rater_user_id)`
- `assessment_section_score` UQ per `(submission_id, section)`
- `assessment_aggregate` 1—1 per `assessment_period`

- `invoice` N—1 `organization`, N—1 `project`, N—1 `user`
- `invoice_approval` N—1 `invoice`, N—1 `user`

- `announcement_target` targets: `organization|domain|project|delivery_pod|cohort`
- `notification` belongs to `user`

---

## 11. Notes / Implementation Guidance

1. **Scope Enforcement**
   - `permission_assignment.scope_type` determines evaluation boundary.
   - `scope_id` identifies the target entity in that boundary.

2. **Time-Aware Constraints**
   - Membership tables (`delivery_pod_membership`, `cohort_membership`) should prevent overlapping active intervals.

3. **Sensitive Data**
   - `person_health_disclosure` must be permission-restricted (separate functional area).

4. **360 Composition**
   - 360 Profile is a composed read model:
     - 360 history + aggregates + interventions
     - plus latest GQ attempts per offering
     - plus person profile metadata
