# Intellibus Platform — Stage-by-Stage Acceptance Criteria Checklist
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This document defines measurable completion criteria for each backend build stage.
A stage is considered complete only when all acceptance criteria are satisfied.

This checklist is intended for execution agents and reviewers.

---

# Stage 0 — Repository & Environment Baseline

## Objectives
Establish technical foundation, environment integrity, and migration workflow.

## Acceptance Criteria

### Repository Structure
- [ ] Monorepo is structured with:
  - `apps/web`
  - `apps/server`
  - `packages/db`
  - `packages/shared`
- [ ] Turborepo builds successfully.
- [ ] Server boots without runtime errors.

### Environment
- [ ] Environment variables validated on boot.
- [ ] Missing required variables cause startup failure.
- [ ] Supabase connection verified.
- [ ] Migration command documented and executable.

### Logging
- [ ] Global error handler implemented.
- [ ] Structured logging enabled (request ID + user ID when available).

**Done When**
- Fresh clone → install → migrate → seed → start → server boots successfully.

---

# Stage 1 — Database Foundation

## Objectives
Implement canonical schema and migration workflow.

## Acceptance Criteria

### Schema
- [ ] All tables from ERD created.
- [ ] All foreign keys enforced.
- [ ] All unique constraints implemented.
- [ ] All enum types defined centrally.

### Migrations
- [ ] Migrations are versioned.
- [ ] Migration rollback tested locally.
- [ ] Seed script inserts:
  - Default domains
  - Internal organization
  - Initial GQ offerings (optional but recommended)

### Integrity
- [ ] Attempting invalid FK insert fails.
- [ ] Attempting duplicate UQ insert fails.

**Done When**
- Database matches ERD exactly.
- No manual DB edits required.

---

# Stage 2 — Authentication & Authorization Engine

## Objectives
Centralize identity and permission enforcement.

## Acceptance Criteria

### Authentication
- [ ] User login works via better-auth.
- [ ] Auth middleware attaches user context to tRPC requests.
- [ ] Unauthorized requests are rejected.

### Authorization Service
- [ ] `authorize(functional_area, level, context)` implemented.
- [ ] Scope inheritance logic implemented.
- [ ] Effective date filtering enforced.
- [ ] Level hierarchy respected (admin > approve > edit > create > view).

### Audit Logging
- [ ] Audit utility implemented.
- [ ] All test mutations produce audit records.
- [ ] Audit table populated correctly.

**Done When**
- A protected endpoint cannot be accessed without proper permission.
- Audit log records permission changes.

---

# Stage 3 — Organizational Structure Module

## Objectives
Enable structural modeling and time-aware memberships.

## Acceptance Criteria

### CRUD Endpoints
- [ ] domain.create/list/update/archive
- [ ] organization.create/list/update/archive
- [ ] project.create/list/update/archive
- [ ] delivery_pod.create/list/update/archive
- [ ] cohort.create/list/update/archive

### Membership
- [ ] delivery_pod_membership create/update/end
- [ ] cohort_membership create/update/end
- [ ] Overlapping membership prevented.
- [ ] Effective date windows respected.

### Authorization
- [ ] All structural mutations permission-gated.
- [ ] Audit logs emitted for structure changes.

**Done When**
- A user can be added to and removed from a pod with effective dates.
- Membership history is preserved.

---

# Stage 4 — People Module

## Objectives
Implement profile and compliance subsystem.

## Acceptance Criteria

### Person Profile
- [ ] person_profile CRUD implemented.
- [ ] person_emergency_contact CRUD implemented.
- [ ] person_compliance_record CRUD implemented.
- [ ] person_health_disclosure restricted via separate functional area.
- [ ] person_interview CRUD implemented with status transitions enforced.

### Validation
- [ ] Sensitive data cannot be accessed without proper permissions.
- [ ] Compliance statuses enforce enum constraints.
- [ ] Interview status transitions enforced.

### Audit
- [ ] Profile edits audited.
- [ ] Compliance updates audited.
- [ ] Interview status changes audited.

**Done When**
- Full person record can be retrieved with permission filtering.
- Unauthorized user cannot view health disclosures.

---

# Stage 5 — GQ Module

## Objectives
Implement objective skill tracking.

## Acceptance Criteria

### GQ Offering
- [ ] gq_offering CRUD implemented.
- [ ] is_active flag enforced for new attempts.

### GQ Attempt
- [ ] gq_attempt lifecycle transitions enforced.
- [ ] attempt_number auto-increments per user/offering.
- [ ] UQ(user_id, gq_offering_id, attempt_number) enforced.
- [ ] Score stored as 0–100.

### Authorization
- [ ] Users can create their own attempts (if allowed).
- [ ] Admin-level permissions required for manual score edits.

### Audit
- [ ] All state transitions logged.

**Done When**
- A user can complete a GQ attempt and see it in history.
- Attempt cannot transition illegally.

---

# Stage 6 — Learning Hub

## Objectives
Implement content, module, assignment, and completion logic.

## Acceptance Criteria

### Learning Content
- [ ] learning_content supports multiple modules.
- [ ] learning_module linked to learning_content.
- [ ] Module ordering enforced via sort_order.

### Assignment
- [ ] learning_assignment supports target_type:
  - user
  - delivery_pod
  - cohort
  - project
- [ ] scope_type supports content or module.
- [ ] Effective dates respected.

### Completion
- [ ] learning_completion enforces one record per (user, module).
- [ ] Override requires override_flag and reason.
- [ ] Completion transitions enforced.

### Authorization
- [ ] Self-completion allowed if permitted.
- [ ] Overrides restricted to admin-level.

**Done When**
- A module can be assigned to a cohort and completed by users.
- Override event produces audit entry.

---

# Stage 7 — 360 Assessment Module

## Objectives
Implement monthly recurring form submission and aggregation.

## Acceptance Criteria

### Assessment Period
- [ ] Unique period per (user, year, month).
- [ ] Period auto-ensured on first submission.

### Submission
- [ ] One submission per rater per period enforced.
- [ ] Draft state editable.
- [ ] Submitted state locked (unless admin reopen enabled).
- [ ] Snapshot fields frozen at submission.

### Section Scores
- [ ] UQ per (submission, section).
- [ ] Section score range validated (0–100).

### Aggregation
- [ ] Aggregation considers only submitted states.
- [ ] role_weight_configuration applied.
- [ ] rater_weight_configuration applied.
- [ ] assessment_aggregate unique per period.

### 360 Profile Endpoint
- [ ] Returns:
  - Latest aggregate
  - Submission history
  - Intervention plans
  - Latest GQ attempts per offering
- [ ] Permission-scoped visibility enforced.

### Audit
- [ ] Submission events logged.
- [ ] Aggregate recalculation logged.
- [ ] Intervention lifecycle logged.

**Done When**
- A full monthly 360 cycle can be executed end-to-end.

---

# Stage 8 — Invoicing Module

## Objectives
Implement submission and approval workflow.

## Acceptance Criteria

### Invoice
- [ ] draft/edit/submit transitions enforced.
- [ ] submitted invoices cannot be edited.
- [ ] rejected invoices can be revised to draft.

### Approval
- [ ] invoice_approval record created per approval/rejection.
- [ ] Invoice status updated based on action.
- [ ] Approver permission validated via functional area.

### Authorization
- [ ] Submitter can only edit own draft.
- [ ] Approver must have invoice.approval:approve.

### Audit
- [ ] All transitions logged.

**Done When**
- An invoice can be created, submitted, approved, and audited.

---

# Stage 9 — Communications

## Objectives
Enable announcements and notifications.

## Acceptance Criteria

### Announcement
- [ ] draft/publish/archive transitions enforced.
- [ ] announcement_target supports:
  - organization
  - domain
  - project
  - delivery_pod
  - cohort

### Notification
- [ ] Notifications created on key workflow events.
- [ ] is_read flag update allowed for self.
- [ ] Email delivery timestamps recorded.

### Authorization
- [ ] Only authorized users can publish announcements.
- [ ] Targeting logic validated.

### Audit
- [ ] Publish and archive logged.

**Done When**
- Announcement can be published to a cohort and notifications generated.

---

# Stage 10 — Reporting & Exports

## Objectives
Enable saved views and export generation.

## Acceptance Criteria

### Dashboard Views
- [ ] view_type required.
- [ ] Filters stored as jsonb.
- [ ] Ownership enforced.

### Exports
- [ ] report_export record created per export.
- [ ] file_ref stored.
- [ ] Permission required for export generation.

### Audit
- [ ] Export generation logged.

**Done When**
- A 360 profile can be exported to PDF and tracked.

---

# Final Acceptance Condition (System Level)

The backend is considered production-ready when:

- [ ] All stages completed.
- [ ] Authorization enforced across all modules.
- [ ] All workflows enforce status transitions.
- [ ] All required audit events are recorded.
- [ ] No table deviates from ERD.
- [ ] No endpoint bypasses authorization.
- [ ] All modules function independently.
- [ ] 360 profile composes GQ + assessment data correctly.
- [ ] Internal invoicing is fully traceable.

---
