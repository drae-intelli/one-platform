# Intellibus Platform — Acceptance Criteria per Stage
Version: v1.0 (Final Draft for Execution)  
Last Updated: 2026-02-16

This document defines measurable, testable acceptance criteria for each backend build stage.
A stage is considered complete only when ALL criteria are satisfied.

This document is intended for:
- Implementation agents
- Reviewers
- Technical leadership sign-off

---

# Stage 0 — Environment & Repository Baseline

## Objective
Establish consistent local and deployment environments with working runtime.

## Acceptance Criteria

### Repository Integrity
- [ ] Monorepo structure is correct:
  - `apps/web`
  - `apps/server`
  - `packages/db`
  - `packages/shared`
- [ ] Turborepo build runs without error.
- [ ] TypeScript compiles across entire repo.
- [ ] No circular dependency warnings.

### Environment
- [ ] `.env.local` files configured and not committed.
- [ ] Server fails fast if required environment variables are missing.
- [ ] Supabase/Postgres connection verified via test query.
- [ ] Health endpoint returns 200 OK.

### Development Boot
- [ ] `bun install` completes without warnings.
- [ ] `bun run db:migrate` applies all migrations successfully.
- [ ] `bun run dev` starts web + server.
- [ ] Auth session can be created.

**Stage Complete When:**  
A new developer can clone → install → migrate → run → log in successfully.

---

# Stage 1 — Database Foundation

## Objective
Implement canonical schema from ERD.

## Acceptance Criteria

### Schema Accuracy
- [ ] All ERD tables exist.
- [ ] All PKs and FKs enforced.
- [ ] All UQ constraints implemented.
- [ ] All enum types match Data Dictionary exactly.
- [ ] `jsonb` fields used where specified.

### Migration Discipline
- [ ] Schema created exclusively via migration files.
- [ ] Migration rollback tested successfully.
- [ ] Seed file inserts:
  - Base organization
  - Base domains
  - Initial GQ offerings (optional)

### Integrity Testing
- [ ] Invalid FK insert fails.
- [ ] Duplicate unique constraint insert fails.
- [ ] Scope-type constraints validated (e.g., self scope requires null scope_id).

**Stage Complete When:**  
Database matches ERD and Data Dictionary exactly.

---

# Stage 2 — Authentication & Authorization Engine

## Objective
Implement centralized identity and permission enforcement.

## Acceptance Criteria

### Authentication
- [ ] Auth middleware attaches user context to all protected routes.
- [ ] Unauthenticated requests return UNAUTHORIZED.
- [ ] Session persists across requests.

### Authorization Engine
- [ ] Central `authorize()` function implemented.
- [ ] Level hierarchy enforced (admin > approve > edit > create > view).
- [ ] Scope inheritance enforced (organization → domain → project → pod).
- [ ] Effective date filtering enforced.

### Validation
- [ ] Permission assignment validates scope rules.
- [ ] Attempt to access protected endpoint without permission returns FORBIDDEN.

### Audit
- [ ] Permission changes create audit log entries.

**Stage Complete When:**  
A user without permission cannot access a restricted endpoint.

---

# Stage 3 — Organizational Structure & Membership

## Objective
Model domains, organizations, projects, pods, cohorts, and memberships.

## Acceptance Criteria

### CRUD
- [ ] Domain create/list/archive works.
- [ ] Organization create/list/archive works.
- [ ] Project create/update/list works.
- [ ] Delivery pod create/update works.
- [ ] Cohort create/update works.

### Membership
- [ ] Pod membership assign and end operations enforce effective dates.
- [ ] Cohort membership assign and end operations enforce effective dates.
- [ ] Overlapping membership for same pod/user prevented.
- [ ] Historical membership retained (no destructive deletes).

### Authorization
- [ ] All structural changes require `governance.structure` or membership functional area permission.

### Audit
- [ ] Membership creation and termination logged.

**Stage Complete When:**  
Users can be assigned to pods and cohorts with history preserved.

---

# Stage 4 — People Module

## Objective
Implement profile, compliance, interviews, and sensitive data controls.

## Acceptance Criteria

### Profile
- [ ] Profile CRUD works.
- [ ] Self-scope edit policy enforced.
- [ ] Sensitive fields excluded from general profile responses.

### Emergency Contacts
- [ ] CRUD works.
- [ ] Primary contact uniqueness enforced per user.

### Compliance
- [ ] Compliance records support status lifecycle.
- [ ] Expiry date stored where applicable.

### Interviews
- [ ] Status transitions enforced.
- [ ] Invalid transitions rejected.
- [ ] Interview status changes audited.

### Health (Restricted)
- [ ] Health endpoints require `people.health`.
- [ ] Health data not returned by default profile endpoint.

**Stage Complete When:**  
Profile + compliance + interviews operate independently and securely.

---

# Stage 5 — GQ Module

## Objective
Implement objective skill tracking.

## Acceptance Criteria

### Offerings
- [ ] Offerings can be created and deactivated.
- [ ] Deactivated offerings block new attempts.

### Attempts
- [ ] One attempt number increments per user/offering.
- [ ] Completed attempt requires score and taken_at.
- [ ] Status transitions validated.
- [ ] Latest attempt query works.

### Authorization
- [ ] Self-scope allowed if policy permits.
- [ ] Admin-level required for manual score override.

### Audit
- [ ] Completion and expiration logged.

**Stage Complete When:**  
User can complete GQ and retrieve latest scores.

---

# Stage 6 — Learning Hub

## Objective
Implement content, modules, assignments, and completion tracking.

## Acceptance Criteria

### Content
- [ ] Content supports multiple modules.
- [ ] Content status transitions enforced.
- [ ] Modules have sort order.

### Assignment
- [ ] Assignment supports:
  - user
  - pod
  - cohort
  - project
- [ ] Effective date enforcement works.
- [ ] Scope type validation enforced (content vs module).

### Completion
- [ ] One completion record per user/module.
- [ ] Completion status transitions validated.
- [ ] Override requires reason and audit entry.

### Authorization
- [ ] Self-completion allowed only with permission.
- [ ] Overrides restricted.

**Stage Complete When:**  
Learning assignment → completion → progress retrieval works end-to-end.

---

# Stage 7 — 360 Assessment System

## Objective
Implement recurring form submission and aggregation.

## Acceptance Criteria

### Period
- [ ] Unique period per (user, year, month).
- [ ] Auto-ensure period endpoint works.

### Submission
- [ ] One submission per rater per period enforced.
- [ ] Draft editable.
- [ ] Submitted locked.
- [ ] Snapshot fields frozen at submit.

### Section Scores
- [ ] Section uniqueness enforced.
- [ ] Score range validated (0–100).

### Aggregation
- [ ] Only submitted assessments included.
- [ ] Weight configuration applied.
- [ ] Aggregate unique per period.
- [ ] Job-ready band computed correctly.

### Profile Composition
- [ ] Endpoint returns:
  - Latest aggregate
  - History (if requested)
  - Intervention plans
  - Latest GQ per offering
- [ ] Permission filtering applied.

### Audit
- [ ] Submission events logged.
- [ ] Aggregate recalculation logged.
- [ ] Intervention lifecycle logged.

**Stage Complete When:**  
Monthly 360 cycle can run without manual database intervention.

---

# Stage 8 — Invoicing System

## Objective
Implement submission and approval workflow.

## Acceptance Criteria

### Submission
- [ ] Draft editable.
- [ ] Submitted locked.
- [ ] Rejected can revert to draft.
- [ ] Period validation enforced.

### Approval
- [ ] Approval creates invoice_approval record.
- [ ] Status updated correctly.
- [ ] Only users with `invoice.approval:approve` may approve.
- [ ] Approval comment stored.

### Authorization
- [ ] Submitter cannot approve own invoice unless policy explicitly allows.

### Audit
- [ ] All transitions logged.

**Stage Complete When:**  
Invoice lifecycle from draft → submit → approve/reject operates cleanly.

---

# Stage 9 — Communications

## Objective
Implement announcements and notifications.

## Acceptance Criteria

### Announcements
- [ ] Targeting works for:
  - organization
  - domain
  - project
  - pod
  - cohort
- [ ] Publish transition enforces status.
- [ ] Expiry timestamp respected.

### Notifications
- [ ] Created on major workflow events.
- [ ] Users can mark as read.
- [ ] Email timestamp recorded (if enabled).

### Authorization
- [ ] Only authorized users can publish announcements.

**Stage Complete When:**  
Publishing announcement triggers in-app notifications for targeted users.

---

# Stage 10 — Reporting & Exports

## Objective
Enable saved views and PDF export tracking.

## Acceptance Criteria

### Dashboard Views
- [ ] View must include view_type.
- [ ] Filters stored as jsonb.
- [ ] Only owner can modify (unless admin).

### Exports
- [ ] PDF export generates file_ref.
- [ ] export.generated logged.
- [ ] Export record stored in report_export table.

### Authorization
- [ ] Export endpoints permission-gated.

**Stage Complete When:**  
A 360 profile and invoice can be exported and traced via audit log.

---

# Final System Acceptance

The backend is production-ready when:

- [ ] All stages complete.
- [ ] All endpoints use shared Zod schemas.
- [ ] All protected endpoints enforce authorization.
- [ ] All mutations write audit logs.
- [ ] ERD matches production schema.
- [ ] No destructive deletes used for historical entities.
- [ ] 360 profile composes GQ and assessment correctly.
- [ ] Invoice approval routing functions correctly.
- [ ] Environment deployment checklist passes.

---

# Definition of Done (System-Level)

The system is considered operational when:

1. A user can:
   - Update their profile
   - Complete a GQ
   - Complete assigned learning
   - Receive a 360 assessment
   - Submit an invoice

2. A lead can:
   - Submit required monthly 360
   - Approve invoices
   - Assign learning to pods
   - View aggregated 360 dashboards

3. An administrator can:
   - Manage permissions
   - View audit logs
   - Export reports
   - Manage structure and memberships

All actions must be:
- Permission-scoped
- Auditable
- Validated against schema
- Enforced by workflow transitions
