# Intellibus Platform — Data Dictionary (Canonical)
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This data dictionary defines the meaning, constraints, and usage of fields across the Intellibus Platform data model.  
It is intended for implementation, governance, and operational alignment.

---

## 0. Standard Definitions

- **PK**: Primary Key  
- **FK**: Foreign Key  
- **UQ**: Unique Constraint  
- **NN**: Not Null  
- `timestamptz`: Timestamp with timezone  
- All IDs are `uuid` unless specified.

---

## 1. Identity & Governance

### 1.1 `user`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Unique system identity for a platform user. |
| email | text | NN, UQ | Login identity email. |
| display_name | text | NN | Display name used across UI and reporting. |
| status | enum | NN | User lifecycle state: `active`, `inactive`, `archived`. |
| default_domain_id | uuid | FK → domain.id | Default domain used for user routing/filtering (optional). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 1.2 `permission_assignment`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Permission assignment identifier. |
| user_id | uuid | FK → user.id, NN | User receiving the permission assignment. |
| functional_area | text | NN | Capability category (e.g., `people`, `learning`, `assessment_360`, `invoicing`). |
| level | enum | NN | Authorization level: `none`, `view`, `create`, `edit`, `approve`, `admin`. |
| scope_type | enum | NN | Structural boundary for evaluation: `self`, `organization`, `domain`, `project`, `delivery_pod`, `cohort`. |
| scope_id | uuid | Cond. NN | Target entity identifier for the scope type; null only when `scope_type=self`. |
| effective_from | date | NN | Start date for the permission. |
| effective_to | date |  | End date for the permission (null indicates active). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

**Notes**
- `scope_type` determines which relationship path is used during authorization evaluation.
- `scope_id` specifies which entity instance the permission applies to.

---

### 1.3 `reporting_relationship`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Reporting relationship identifier. |
| manager_user_id | uuid | FK → user.id, NN | User serving as manager/lead/approver. |
| report_user_id | uuid | FK → user.id, NN | User being managed/overseen. |
| relationship_type | text | NN | Relationship classification (e.g., `team_lead`, `coach`, `invoice_approver`, `manager`). |
| purpose | text |  | Optional specialization field for downstream routing (e.g., invoice approvals). |
| effective_from | date | NN | Start date for the relationship. |
| effective_to | date |  | End date for the relationship. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 1.4 `audit_log`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Audit event identifier. |
| actor_user_id | uuid | FK → user.id | User who performed the action (null indicates system). |
| action | text | NN | Action key (e.g., `invoice.submitted`, `assessment.submitted`, `permission.updated`). |
| entity_type | text | NN | Entity/table name affected. |
| entity_id | uuid | NN | Primary identifier of affected entity. |
| occurred_at | timestamptz | NN | Timestamp when the action occurred. |
| old_value | jsonb |  | Previous entity values (when applicable). |
| new_value | jsonb |  | Updated entity values (when applicable). |
| metadata | jsonb |  | Additional context (request id, reason, etc.). |

---

## 2. Organization Structure & Delivery

### 2.1 `organization`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Organization identifier (includes clients). |
| name | text | NN | Organization/client name. |
| type | enum | NN | Organization type: `internal`, `client`, `partner`. |
| status | enum | NN | Lifecycle state: `active`, `archived`. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Timestamp when archived. |

---

### 2.2 `domain`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Domain identifier. |
| name | text | NN, UQ | Domain name (e.g., Academy, Client Delivery). |
| status | enum | NN | Lifecycle state: `active`, `archived`. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Timestamp when archived. |

---

### 2.3 `project`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Project identifier. |
| organization_id | uuid | FK → organization.id, NN | Owning organization/client. |
| domain_id | uuid | FK → domain.id, NN | Domain classification. |
| name | text | NN | Project name. |
| status | enum | NN | Lifecycle state: `planned`, `active`, `paused`, `completed`, `archived`. |
| start_date | date |  | Planned/actual start date. |
| end_date | date |  | Planned/actual end date. |
| description | text |  | Project description. |
| external_ref | text |  | External reference (e.g., Linear URL/ID). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Timestamp when archived. |

---

### 2.4 `delivery_pod`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Delivery pod identifier. |
| project_id | uuid | FK → project.id, NN | Parent project identifier. |
| name | text | NN | Pod/team name. |
| status | enum | NN | Lifecycle state: `active`, `inactive`, `archived`. |
| effective_from | date | NN | Date pod became active. |
| effective_to | date |  | Date pod ended (null indicates active). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Timestamp when archived. |

---

### 2.5 `delivery_pod_membership`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Membership record identifier. |
| delivery_pod_id | uuid | FK → delivery_pod.id, NN | Pod the user is assigned to. |
| user_id | uuid | FK → user.id, NN | Assigned user. |
| member_role | enum | NN | Member type: `member`, `lead`. |
| utilization_pct | numeric(5,2) |  | Planned utilization percentage (0–100). |
| effective_from | date | NN | Start date of membership. |
| effective_to | date |  | End date of membership. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

**Notes**
- Membership is time-aware; overlapping membership intervals should be prevented.

---

### 2.6 `cohort`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Cohort identifier. |
| name | text | NN | Cohort name. |
| start_date | date |  | Cohort start date. |
| end_date | date |  | Cohort end date. |
| status | enum | NN | Lifecycle state: `active`, `archived`. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Timestamp when archived. |

---

### 2.7 `cohort_membership`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Cohort membership identifier. |
| cohort_id | uuid | FK → cohort.id, NN | Cohort identifier. |
| user_id | uuid | FK → user.id, NN | User identifier. |
| effective_from | date | NN | Membership start date. |
| effective_to | date |  | Membership end date. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

## 3. People & Compliance

### 3.1 `person_profile`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Profile identifier. |
| user_id | uuid | FK → user.id, NN, UQ | User associated with this profile. |
| full_name | text | NN | Full legal or preferred name. |
| photo_url | text |  | Profile image reference. |
| engagement_type | text |  | Engagement classification (employee/contractor/student/intern). |
| role_title | text |  | Role/title label. |
| availability_text | text |  | Free-form availability note. |
| availability_hours_per_week | numeric(5,2) |  | Numeric weekly availability estimate. |
| personal_email | text |  | Personal email contact. |
| work_email | text |  | Work email contact. |
| contact_number | text |  | Primary phone number. |
| home_location | text |  | Home location. |
| work_location | text |  | Work location. |
| parish | text |  | Parish designation. |
| dob | date |  | Date of birth. |
| resume_url | text |  | Resume document link. |
| field_of_study | text |  | Field of study label. |
| primary_tech_stack | text |  | Primary technical stack designation. |
| gq_status | text |  | Optional derived GQ summary label. |
| slideware_url | text |  | Slideware reference link. |
| predictive_index | text |  | Predictive Index value or reference. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 3.2 `person_emergency_contact`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Emergency contact identifier. |
| user_id | uuid | FK → user.id, NN | User associated with the emergency contact. |
| name | text | NN | Emergency contact full name. |
| phone | text | NN | Emergency contact phone number. |
| relationship | text | NN | Relationship to user. |
| is_primary | boolean | NN | Indicates primary emergency contact. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 3.3 `person_health_disclosure` (Restricted)

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Health disclosure identifier. |
| user_id | uuid | FK → user.id, NN, UQ | User associated with health disclosures. |
| food_allergies | text |  | Food allergy disclosures. |
| dietary_restrictions | text |  | Dietary restriction disclosures. |
| medical_conditions | text |  | Medical condition disclosures. |
| updated_at | timestamptz | NN | Last update timestamp. |

**Notes**
- Access must be restricted via functional permissions (separate functional area).

---

### 3.4 `person_compliance_record`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Compliance record identifier. |
| user_id | uuid | FK → user.id, NN | User subject of compliance. |
| compliance_type | text | NN | Compliance type key (e.g., `nda`, `drug_test`, `background_check`). |
| status | enum | NN | Compliance state: `not_required`, `required`, `in_progress`, `complete`, `expired`, `rejected`. |
| effective_date | date |  | Effective date of compliance. |
| expiry_date | date |  | Expiration date (where applicable). |
| evidence_url | text |  | Link/reference to evidence document. |
| notes | text |  | Administrative notes. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 3.5 `person_interview`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Interview record identifier. |
| user_id | uuid | FK → user.id, NN | Interview subject. |
| interviewer_user_id | uuid | FK → user.id | Interviewer (if platform user). |
| interviewer_name | text |  | Interviewer name (if not platform user). |
| status | enum | NN | Interview workflow state: `scheduled`, `completed`, `feedback_pending`, `recommended`, `not_recommended`, `on_hold`, `cancelled`. |
| feedback | text |  | Interview feedback notes. |
| interviewed_at | timestamptz |  | Interview timestamp. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

## 4. GQ Testing (Objective Skill)

### 4.1 `gq_offering`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | GQ offering identifier. |
| name | text | NN, UQ | Name of the GQ test (e.g., ReactJs, SQL). |
| category | text |  | Categorization for filtering (e.g., frontend, data, QA). |
| description | text |  | Description of assessment. |
| is_active | boolean | NN | Indicates if the offering is active. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 4.2 `gq_attempt`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | GQ attempt identifier. |
| user_id | uuid | FK → user.id, NN | User taking the assessment. |
| gq_offering_id | uuid | FK → gq_offering.id, NN | Assessment being taken. |
| attempt_number | int | NN | Sequence number for attempts per offering. |
| status | enum | NN | Attempt status: `not_started`, `in_progress`, `completed`, `expired`. |
| score_0_100 | numeric(5,2) |  | Score on a 0–100 scale. |
| taken_at | timestamptz |  | Timestamp when completed. |
| expires_at | timestamptz |  | Expiration timestamp for the attempt (optional). |
| evidence_url | text |  | Link to evidence/report/certification. |
| source | text |  | Source system/vendor identifier. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

## 5. Learning Hub

### 5.1 `learning_content`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Learning content identifier. |
| title | text | NN | Training content title. |
| description | text |  | Training content description. |
| program | enum | NN | Program classification: `academy`, `client_delivery`, `internal_delivery`, `ops_resources`. |
| status | enum | NN | Lifecycle state: `draft`, `active`, `archived`. |
| organization_id | uuid | FK → organization.id | Optional organization association. |
| domain_id | uuid | FK → domain.id | Optional domain association. |
| role_type | text |  | Optional role targeting label. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Archive timestamp. |

---

### 5.2 `learning_module`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Learning module identifier. |
| learning_content_id | uuid | FK → learning_content.id, NN | Parent learning content identifier. |
| title | text | NN | Module title. |
| content_type | enum | NN | Module type: `link`, `document`, `video`. |
| url | text | NN | Resource location. |
| estimated_minutes | int |  | Estimated completion time. |
| sort_order | int | NN | Ordering index within content. |
| is_required_default | boolean | NN | Default required indicator. |
| status | enum | NN | Module state: `active`, `archived`. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Archive timestamp. |

---

### 5.3 `learning_assignment`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Learning assignment identifier. |
| target_type | enum | NN | Target entity type: `user`, `delivery_pod`, `cohort`, `project`. |
| target_id | uuid | NN | Target entity identifier. |
| scope_type | enum | NN | Assignment scope: `content` or `module`. |
| learning_content_id | uuid | FK → learning_content.id | Assigned content (if scope_type=content). |
| learning_module_id | uuid | FK → learning_module.id | Assigned module (if scope_type=module). |
| is_required | boolean | NN | Required vs optional assignment. |
| effective_from | date | NN | Start date of assignment. |
| effective_to | date |  | End date of assignment. |
| due_date | date |  | Due date (optional). |
| assignment_source | text | NN | Assignment source classification (e.g., manual, program, project_based). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 5.4 `learning_completion`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Completion record identifier. |
| user_id | uuid | FK → user.id, NN | Learner identifier. |
| learning_module_id | uuid | FK → learning_module.id, NN | Module identifier. |
| marked_by_user_id | uuid | FK → user.id | Marker (null indicates self). |
| status | enum | NN | Completion state: `not_started`, `in_progress`, `completed`. |
| completed_at | timestamptz |  | Completion timestamp. |
| override_flag | boolean | NN | Indicates admin override action. |
| override_reason | text |  | Reason for override. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

## 6. 360 Assessments (Recurring Evaluation)

### 6.1 `assessment_period`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Assessment period identifier. |
| user_id | uuid | FK → user.id, NN | User being assessed. |
| period_year | int | NN | Assessment year. |
| period_month | int | NN | Assessment month (1–12). |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 6.2 `assessment_submission`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Submission identifier. |
| assessment_period_id | uuid | FK → assessment_period.id, NN | Period identifier. |
| rater_user_id | uuid | FK → user.id, NN | Rater submitting the form. |
| rater_type | enum | NN | Rater classification: team_lead, coach, peer, cross_functional, self, client_stakeholder. |
| state | enum | NN | Submission state: `draft`, `submitted`. |
| last_saved_at | timestamptz |  | Draft save timestamp. |
| submitted_at | timestamptz |  | Submission timestamp. |
| snapshot_role_type | text | NN | Role type at time of submission. |
| snapshot_level | text |  | Level at time of submission. |
| snapshot_domain_ids | uuid[] |  | Domain context at time of submission. |
| snapshot_project_ids | uuid[] |  | Project context at time of submission. |
| snapshot_delivery_pod_ids | uuid[] |  | Pod context at time of submission. |
| snapshot_cohort_id | uuid |  | Cohort context at time of submission. |
| snapshot_team_lead_id | uuid |  | Team lead at time of submission. |
| snapshot_coach_ids | uuid[] |  | Coach context at time of submission. |
| snapshot_work_mode | text |  | Work mode at time of submission. |
| snapshot_utilization_target | numeric(5,2) |  | Utilization target at time of submission. |
| snapshot_current_utilization | numeric(5,2) |  | Utilization actual at time of submission. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 6.3 `assessment_section_score`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Section score identifier. |
| assessment_submission_id | uuid | FK → assessment_submission.id, NN | Submission identifier. |
| section | enum | NN | Section key: attendance, execution, culture, academy, impact, risk_support, development_plan, overall_notes. |
| score_0_100 | numeric(5,2) |  | Section score (0–100). |
| notes | text |  | Qualitative commentary. |
| evidence | jsonb |  | Structured evidence links and references. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 6.4 `assessment_aggregate`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Aggregate identifier. |
| assessment_period_id | uuid | FK → assessment_period.id, NN, UQ | Period identifier (one aggregate per period). |
| attendance_score | numeric(5,2) |  | Aggregated attendance score. |
| execution_score | numeric(5,2) |  | Aggregated execution score. |
| culture_score | numeric(5,2) |  | Aggregated culture score. |
| academy_score | numeric(5,2) |  | Aggregated academy score (conditional). |
| impact_score | numeric(5,2) |  | Aggregated impact score. |
| job_ready_score | numeric(5,2) | NN | Overall job-ready score (0–100). |
| job_ready_band | enum | NN | Banding: ready_now, near_ready, developing, not_ready. |
| calculated_at | timestamptz | NN | Calculation timestamp. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 6.5 `intervention_plan`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Intervention identifier. |
| assessment_period_id | uuid | FK → assessment_period.id, NN | Associated assessment period. |
| owner_user_id | uuid | FK → user.id | Owner of the intervention action. |
| intervention_type | text | NN | Type of intervention (e.g., skill sprint, pairing). |
| timeline | text |  | Timeline definition. |
| success_metric | text |  | Success criteria. |
| status | enum | NN | State: planned, in_progress, completed, cancelled. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 6.6 `role_weight_configuration`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Role weight configuration identifier. |
| role_type | text | NN, UQ | Role type key (e.g., software_engineer, intern, academy_student). |
| weights | jsonb | NN | Weight configuration JSON for score aggregation. |
| effective_from | date | NN | Start date of configuration validity. |
| effective_to | date |  | End date of configuration validity. |
| updated_at | timestamptz | NN | Last update timestamp. |

---

### 6.7 `rater_weight_configuration`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Rater weight configuration identifier. |
| rater_type | text | NN, UQ | Rater type key. |
| weight | numeric(6,3) | NN | Weight applied during aggregation. |
| effective_from | date | NN | Start date of configuration validity. |
| effective_to | date |  | End date of configuration validity. |
| updated_at | timestamptz | NN | Last update timestamp. |

---

## 7. Invoicing

### 7.1 `invoice`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Invoice identifier. |
| user_id | uuid | FK → user.id, NN | Invoice submitter. |
| organization_id | uuid | FK → organization.id, NN | Organization/client billed. |
| project_id | uuid | FK → project.id, NN | Project billed. |
| delivery_pod_id | uuid | FK → delivery_pod.id | Pod reference (optional). |
| period_start | date | NN | Invoice period start. |
| period_end | date | NN | Invoice period end. |
| units | numeric(10,2) | NN | Units billed. |
| unit_type | text | NN | Unit label (e.g., hours). |
| notes | text |  | Invoice notes. |
| attachment_urls | text[] |  | Supporting evidence attachments. |
| status | enum | NN | Invoice status: draft, submitted, approved, rejected. |
| submitted_at | timestamptz |  | Submission timestamp. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 7.2 `invoice_approval`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Approval record identifier. |
| invoice_id | uuid | FK → invoice.id, NN | Invoice identifier. |
| approver_user_id | uuid | FK → user.id, NN | Approver user identifier. |
| action | enum | NN | Approval action: approved, rejected. |
| comment | text |  | Optional approval comment. |
| acted_at | timestamptz | NN | Timestamp when action occurred. |

---

## 8. Communications

### 8.1 `announcement`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Announcement identifier. |
| author_user_id | uuid | FK → user.id, NN | Author user identifier. |
| title | text | NN | Announcement title. |
| body | text | NN | Announcement body. |
| priority | enum | NN | Priority: normal, high, critical. |
| status | enum | NN | Status: draft, published, archived. |
| published_at | timestamptz |  | Publish timestamp. |
| expires_at | timestamptz |  | Expiry timestamp. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |
| archived_at | timestamptz |  | Archive timestamp. |

---

### 8.2 `announcement_target`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Announcement target identifier. |
| announcement_id | uuid | FK → announcement.id, NN | Announcement identifier. |
| target_type | enum | NN | Target type: organization, domain, project, delivery_pod, cohort. |
| target_id | uuid | NN | Target identifier. |

---

### 8.3 `notification`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Notification identifier. |
| user_id | uuid | FK → user.id, NN | Recipient user identifier. |
| event_type | text | NN | Event key for the notification. |
| entity_type | text |  | Related entity type. |
| entity_id | uuid |  | Related entity id. |
| message | text | NN | Notification message string. |
| is_read | boolean | NN | Read flag. |
| in_app_delivered_at | timestamptz |  | In-app delivery timestamp. |
| email_delivered_at | timestamptz |  | Email delivery timestamp. |
| email_delivery_status | text |  | Email delivery status/metadata. |
| created_at | timestamptz | NN | Creation timestamp. |

---

### 8.4 `notification_template`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Notification template identifier. |
| event_type | text | NN, UQ | Event key supported by this template. |
| subject_template | text | NN | Email subject template string. |
| body_template | text | NN | Email body template string. |
| is_enabled | boolean | NN | Enabled/disabled flag. |
| updated_at | timestamptz | NN | Update timestamp. |

---

## 9. Analytics & Reporting

### 9.1 `dashboard_view`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Saved view identifier. |
| user_id | uuid | FK → user.id, NN | Owner user identifier. |
| name | text | NN | View name label. |
| view_type | text | NN | Dataset discriminator controlling query + UI rendering (e.g., assessment_360, learning_progress, invoicing). |
| filters | jsonb | NN | Filter object applied to the view. |
| created_at | timestamptz | NN | Record creation timestamp. |
| updated_at | timestamptz | NN | Record update timestamp. |

---

### 9.2 `report_export`

| Field | Type | Constraints | Definition |
|---|---|---|---|
| id | uuid | PK | Export record identifier. |
| generated_by_user_id | uuid | FK → user.id, NN | User who generated the export. |
| export_type | text | NN | Export type key (e.g., assessment_pdf, invoice_pdf). |
| entity_type | text |  | Export entity type. |
| entity_id | uuid |  | Export entity id. |
| filters | jsonb |  | Export filter context. |
| generated_at | timestamptz | NN | Export generation timestamp. |
| file_ref | text |  | Storage reference key. |
| created_at | timestamptz | NN | Record creation timestamp. |

---

## 10. Enumerations (Canonical)

### User Status
- `active`
- `inactive`
- `archived`

### Permission Level
- `none`
- `view`
- `create`
- `edit`
- `approve`
- `admin`

### Permission Scope Type
- `self`
- `organization`
- `domain`
- `project`
- `delivery_pod`
- `cohort`

### Project Status
- `planned`
- `active`
- `paused`
- `completed`
- `archived`

### Delivery Pod Status
- `active`
- `inactive`
- `archived`

### Member Role (Pod)
- `member`
- `lead`

### Cohort Status
- `active`
- `archived`

### Compliance Status
- `not_required`
- `required`
- `in_progress`
- `complete`
- `expired`
- `rejected`

### Interview Status
- `scheduled`
- `completed`
- `feedback_pending`
- `recommended`
- `not_recommended`
- `on_hold`
- `cancelled`

### GQ Attempt Status
- `not_started`
- `in_progress`
- `completed`
- `expired`

### Learning Content Program
- `academy`
- `client_delivery`
- `internal_delivery`
- `ops_resources`

### Learning Content Status
- `draft`
- `active`
- `archived`

### Learning Module Type
- `link`
- `document`
- `video`

### Learning Module Status
- `active`
- `archived`

### Learning Completion Status
- `not_started`
- `in_progress`
- `completed`

### Assessment Submission State
- `draft`
- `submitted`

### Assessment Section
- `attendance`
- `execution`
- `culture`
- `academy`
- `impact`
- `risk_support`
- `development_plan`
- `overall_notes`

### Job Ready Band
- `ready_now`
- `near_ready`
- `developing`
- `not_ready`

### Intervention Status
- `planned`
- `in_progress`
- `completed`
- `cancelled`

### Invoice Status
- `draft`
- `submitted`
- `approved`
- `rejected`

### Invoice Approval Action
- `approved`
- `rejected`

### Announcement Priority
- `normal`
- `high`
- `critical`

### Announcement Status
- `draft`
- `published`
- `archived`
