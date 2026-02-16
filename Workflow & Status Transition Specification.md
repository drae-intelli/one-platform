# Intellibus Platform — Workflow & Status Transition Specification
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This document defines the canonical workflows and permitted status transitions for the Intellibus Platform.
It is normative for backend implementation: API procedures MUST enforce these rules.

---

## 1. General Workflow Standards

### 1.1 Default Policy
- All workflow entities are **deny-by-default** for state transitions.
- Only transitions explicitly listed in this document are permitted.

### 1.2 Audit Requirements
The following workflow events MUST generate `audit_log` records:
- Creation of workflow entities
- State transitions
- Approvals/rejections
- Overrides and administrative actions

### 1.3 Editability Rules
Unless otherwise stated:
- Entities in `draft` (or equivalent) are editable.
- Entities in `submitted` / `approved` / `archived` are not editable except by users with an admin-level permission in the corresponding functional area.
- Where edits are permitted post-transition, they MUST be auditable.

### 1.4 Timestamps
For all state transitions:
- The system MUST set a corresponding timestamp field where defined (e.g., `submitted_at`, `published_at`).
- Transitions MUST be idempotent where applicable (calling submit twice must not create duplicate state entries).

---

## 2. 360 Assessments (Recurring Evaluation)

### 2.1 Entities
- `assessment_period`
- `assessment_submission` *(form submission)*
- `assessment_section_score`
- `assessment_aggregate`
- `intervention_plan`

### 2.2 Assessment Period Lifecycle
`assessment_period` is created/ensured per assessed user per month.

**Constraints**
- One record per `(user_id, period_year, period_month)`.

**Workflow**
- The system creates the period on-demand when a submission is initiated or when a scheduled job generates periods.
- No explicit status is required for `assessment_period`.

**Audit**
- `assessment.period.created` (optional)
- `assessment.period.ensured` (optional)

---

### 2.3 Assessment Submission Workflow (Form Submission)

#### States
`assessment_submission.state` ∈ `{ draft, submitted }`

#### Business Rules
1. One submission per rater per period:
   - UQ: `(assessment_period_id, rater_user_id)`
2. Drafts may be saved repeatedly.
3. Submissions may be edited in draft state.
4. Submission finalization occurs via the `submitted` state.
5. Post-submission edits are restricted:
   - Admin override allowed only with explicit permissions and audit entries.

#### Transition Table

| Current State | Action | Next State | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create_submission | draft | authorized rater | create record, set `created_at` |
| draft | save_draft | draft | submission owner or admin | set `last_saved_at`, write audit |
| draft | submit | submitted | submission owner or admin | set `submitted_at`, freeze snapshot fields, write audit |
| submitted | admin_reopen *(optional)* | draft | admin only | set `submitted_at = null`, write audit |

**Canonical Rule (v1):**
- `admin_reopen` is optional. If enabled, it must be explicitly permission-gated.

**Audit Actions (Required)**
- `assessment.submission.created`
- `assessment.submission.saved_draft`
- `assessment.submission.submitted`
- `assessment.submission.reopened` *(if enabled)*

---

### 2.4 Assessment Section Scoring
`assessment_section_score` holds section-level numeric scores and notes.

**Rules**
- In `draft`, section scores may be created/updated.
- In `submitted`, section scores are immutable unless admin override is enabled.

**Constraint**
- Recommended UQ: `(assessment_submission_id, section)`.

**Audit**
- `assessment.section_score.upserted`
- `assessment.section_score.updated`
- `assessment.section_score.overridden` *(admin override)*

---

### 2.5 Assessment Aggregation
`assessment_aggregate` stores calculated outputs per period.

**Triggering Conditions**
Aggregation may be triggered by:
- A submission being finalized (`draft → submitted`)
- An admin invoking recalc
- A scheduled job

**Rules**
- One aggregate per period: `assessment_aggregate.assessment_period_id` is unique.
- Aggregation uses active `role_weight_configuration` and `rater_weight_configuration`.
- Aggregation MUST consider only submissions in `submitted` state.

**Audit**
- `assessment.aggregate.calculated`
- `assessment.aggregate.recalculated`

---

### 2.6 Intervention Plan Workflow
`intervention_plan.status` ∈ `{ planned, in_progress, completed, cancelled }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create | planned | authorized (assessment.interventions:create) | create record, write audit |
| planned | start | in_progress | owner or admin | write audit |
| in_progress | complete | completed | owner or admin | write audit |
| planned | cancel | cancelled | owner or admin | write audit |
| in_progress | cancel | cancelled | owner or admin | write audit |

**Audit**
- `assessment.intervention.created`
- `assessment.intervention.started`
- `assessment.intervention.completed`
- `assessment.intervention.cancelled`

---

## 3. GQ Testing (Objective Skill Assessment)

### 3.1 Entities
- `gq_offering`
- `gq_attempt`

### 3.2 GQ Offering Lifecycle
`gq_offering.is_active` ∈ `{ true, false }`

**Rules**
- Offerings may be created/edited by authorized administrators.
- Deactivation (`is_active=false`) prevents new attempts (policy-based).
- Existing attempts remain viewable.

**Audit**
- `gq.offering.created`
- `gq.offering.updated`
- `gq.offering.deactivated`

---

### 3.3 GQ Attempt Workflow
`gq_attempt.status` ∈ `{ not_started, in_progress, completed, expired }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create_attempt | not_started | authorized (gq.attempts:create) | set attempt_number, write audit |
| not_started | begin | in_progress | attempt owner or admin | write audit |
| in_progress | complete | completed | attempt owner or admin | set `taken_at`, set `score_0_100`, write audit |
| completed | expire | expired | admin/system | set `expires_at`, write audit |
| not_started | cancel *(optional)* | expired | admin/system | write audit |

**Notes**
- Attempt completion is the only transition that requires a score.
- Expiration may be automated if policy requires.

**Audit**
- `gq.attempt.created`
- `gq.attempt.began`
- `gq.attempt.completed`
- `gq.attempt.expired`

---

## 4. Learning Hub

### 4.1 Entities
- `learning_content`
- `learning_module`
- `learning_assignment`
- `learning_completion`

### 4.2 Learning Content Workflow
`learning_content.status` ∈ `{ draft, active, archived }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create | draft | authorized (learning.content:create) | create record, write audit |
| draft | publish | active | authorized (learning.content:edit/admin) | write audit |
| active | archive | archived | authorized (learning.content:admin) | set `archived_at`, write audit |
| draft | archive | archived | authorized (learning.content:admin) | set `archived_at`, write audit |

**Audit**
- `learning.content.created`
- `learning.content.published`
- `learning.content.archived`

---

### 4.3 Learning Module Workflow
`learning_module.status` ∈ `{ active, archived }`

**Rules**
- Modules are created under learning content.
- Modules may be archived but not hard-deleted by default.
- Modules must support ordering via `sort_order`.

**Audit**
- `learning.module.created`
- `learning.module.updated`
- `learning.module.archived`

---

### 4.4 Learning Assignment Workflow
Assignments do not require a status field; they are effective-dated using:
- `effective_from`
- `effective_to`

**Rules**
- Assignment may target: `user`, `delivery_pod`, `cohort`, `project`.
- Assignment scope may be: `content` or `module`.
- Assignments may be edited; changes must be auditable.

**Audit**
- `learning.assignment.created`
- `learning.assignment.updated`
- `learning.assignment.ended` *(set effective_to)*

---

### 4.5 Learning Completion Workflow
`learning_completion.status` ∈ `{ not_started, in_progress, completed }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | initialize *(optional)* | not_started | system | create record |
| not_started | start | in_progress | user (self) or admin | write audit |
| in_progress | complete | completed | user (self) or admin | set `completed_at`, write audit |
| completed | admin_reset | not_started | admin only | clear `completed_at`, set override fields, write audit |

**Override Rules**
- Overrides require:
  - `override_flag=true`
  - `override_reason` provided
  - `marked_by_user_id` recorded
- Overrides must always emit audit logs.

**Audit**
- `learning.completion.started`
- `learning.completion.completed`
- `learning.completion.overridden`
- `learning.completion.reset`

---

## 5. Invoicing

### 5.1 Entities
- `invoice`
- `invoice_approval`

### 5.2 Invoice Workflow
`invoice.status` ∈ `{ draft, submitted, approved, rejected }`

#### Business Rules
1. Only invoices in `draft` are freely editable by the submitter.
2. Submission finalizes the invoice content.
3. Approval actions are append-only in `invoice_approval`.
4. Status transitions MUST be enforced; direct editing of status without workflow action is prohibited.

#### Transition Table

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create_invoice | draft | authorized submitter | create record, write audit |
| draft | update_invoice | draft | submitter or admin | write audit |
| draft | submit_invoice | submitted | submitter or admin | set `submitted_at`, write audit |
| submitted | approve_invoice | approved | authorized approver | create `invoice_approval`, write audit |
| submitted | reject_invoice | rejected | authorized approver | create `invoice_approval`, write audit |
| rejected | revise_invoice | draft | submitter or admin | write audit |

**Audit**
- `invoice.created`
- `invoice.updated`
- `invoice.submitted`
- `invoice.approved`
- `invoice.rejected`
- `invoice.revised`

---

### 5.3 Invoice Approval Workflow
`invoice_approval.action` ∈ `{ approved, rejected }`

**Rules**
- Every approval/rejection must create an `invoice_approval` record.
- The invoice status is updated based on the latest action.
- Approver identity is always recorded.

**Audit**
- `invoice.approval.recorded`

---

## 6. Communications

### 6.1 Announcement Workflow
`announcement.status` ∈ `{ draft, published, archived }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | create | draft | authorized (comms.announcements:create) | create record, write audit |
| draft | publish | published | authorized | set `published_at`, write audit |
| published | archive | archived | authorized (admin) | set `archived_at`, write audit |
| draft | archive | archived | authorized (admin) | set `archived_at`, write audit |

**Audit**
- `announcement.created`
- `announcement.published`
- `announcement.archived`

---

### 6.2 Notification Workflow
Notifications do not require a status lifecycle; they contain read and delivery markers.

**Rules**
- Notifications are created on system events.
- User can mark `is_read=true` (self scope).
- Email delivery timestamps may be set by delivery services.

**Audit**
- `notification.created`
- `notification.read` *(optional, based on audit policy)*

---

## 7. People: Interview Workflow (Pipeline State)

### 7.1 Interview Status
`person_interview.status` ∈  
`{ scheduled, completed, feedback_pending, recommended, not_recommended, on_hold, cancelled }`

**Transition Table**

| Current Status | Action | Next Status | Allowed By | Required Side Effects |
|---|---|---|---|---|
| *(none)* | schedule | scheduled | authorized (people.interview:create) | create record, write audit |
| scheduled | mark_completed | completed | interviewer/admin | set `interviewed_at`, write audit |
| completed | request_feedback | feedback_pending | interviewer/admin | write audit |
| feedback_pending | recommend | recommended | interviewer/admin | write audit |
| feedback_pending | reject | not_recommended | interviewer/admin | write audit |
| scheduled | cancel | cancelled | interviewer/admin | write audit |
| scheduled/completed/feedback_pending | hold | on_hold | interviewer/admin | write audit |

**Audit**
- `interview.created`
- `interview.completed`
- `interview.feedback_pending`
- `interview.recommended`
- `interview.not_recommended`
- `interview.cancelled`
- `interview.on_hold`

---

## 8. Analytics & Reporting

### 8.1 Saved Dashboard Views
No status is required; the saved view is CRUD with ownership.

**Rules**
- Only the owner or an admin may modify/delete a saved view.
- `view_type` is required to bind filters to a dataset.

**Audit**
- `dashboard_view.created`
- `dashboard_view.updated`
- `dashboard_view.deleted`

---

### 8.2 Report Exports
Exports are append-only records with file references.

**Rules**
- Export creation must be permission-gated (exports may expose sensitive data).
- Exports must record filter/entity context where applicable.

**Audit**
- `export.generated`

---

## 9. Summary of Canonical Status Entities

| Entity | Field | Allowed Values |
|---|---|---|
| assessment_submission | state | draft, submitted |
| intervention_plan | status | planned, in_progress, completed, cancelled |
| gq_attempt | status | not_started, in_progress, completed, expired |
| learning_content | status | draft, active, archived |
| learning_module | status | active, archived |
| learning_completion | status | not_started, in_progress, completed |
| invoice | status | draft, submitted, approved, rejected |
| announcement | status | draft, published, archived |
| person_interview | status | scheduled, completed, feedback_pending, recommended, not_recommended, on_hold, cancelled |

---
