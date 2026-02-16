# Backend Groundwork Plan (Staged Build Guide)

## Stage 0 — Repository + Environment Baseline

1. **Confirm monorepo structure** (turborepo) and identify:

   * `apps/web` (Next.js)
   * `apps/server` or equivalent (tRPC backend)
   * `packages/db` (Drizzle schema + migrations)
   * `packages/shared` (shared types, zod schemas)
2. **Create environment variable contract** (and validate on boot):

   * `SUPABASE_URL`, `SUPABASE_ANON_KEY` (if needed), `SUPABASE_SERVICE_ROLE_KEY` (server only)
   * DB connection string for Drizzle migrations
   * better-auth secrets, callback URLs
   * email provider env placeholders (future)
3. **Add baseline logging + error formatting**

   * structured server logs (request id, user id if present)
   * tRPC error formatter standardized

---

## Stage 1 — Database Foundation (Schema + Migrations)

4. **Implement Drizzle schema package**

   * create enums used across tables (status enums, etc.)
   * define tables with indexes + constraints per ERD
5. **Establish migration workflow**

   * generate + apply migrations locally
   * document commands the team will use
6. **Seed minimal reference data**

   * insert initial `domain` records (Academy, Client Delivery, Internal Delivery, Ops/Resources)
   * insert initial `organization` for Intellibus
   * insert initial `gq_offering` list (your current GQs) *(optional in stage 1, but recommended early)*

Deliverable: Database boots cleanly with migrations and seeds.

---

## Stage 2 — AuthN + Core Governance Services (Required Before Modules)

7. **Implement authentication using better-auth**

   * session creation + retrieval
   * middleware to attach `ctx.user` to all tRPC calls
8. **Implement authorization engine (function-based)**

   * create a shared `authorize()` function that evaluates:

     * functional_area + required level
     * scope_type + scope_id resolution rules
     * effective dating
   * implement scope match helpers:

     * organization scope checks
     * domain scope checks
     * project scope checks
     * delivery_pod scope checks
     * cohort scope checks
     * self scope checks
9. **Implement audit logging service**

   * create an `audit.write()` utility
   * standardize action names (e.g., `assessment.submitted`, `invoice.approved`)
   * integrate audit calls into “mutating” procedures by default (create/update/status changes)

Deliverable: Any endpoint can enforce permissions + write audit logs consistently.

---

## Stage 3 — Core “Org Model” Read APIs (Foundation for Everything Else)

10. **Build core read-only endpoints (tRPC routers)**

* `domain.list`
* `organization.list`
* `project.list` (with org + domain join)
* `deliveryPod.list` (by project)
* `cohort.list`

11. **Build membership endpoints (time-aware)**

* `deliveryPod.assignMember` / `deliveryPod.removeMember`
* `cohort.addMember` / `cohort.removeMember`
* enforce constraints:

  * no overlapping active memberships
  * utilization bounds (0–100)
* audit all membership changes

Deliverable: Structure and membership can be managed and queried reliably.

---

## Stage 4 — People Module (Profiles First)

12. **Implement People profile CRUD**

* `people.createOrUpdateProfile`
* `people.getProfile`
* `people.list` (filtered by domain/project/pod/cohort as allowed)

13. **Implement People sub-entities**

* emergency contacts CRUD
* compliance records CRUD
* interviews CRUD (include new `status` field)
* health disclosure CRUD (restricted permissions)

14. **Add “People view model” aggregator endpoint**

* `people.getPersonSummary(userId)` returns:

  * profile
  * active memberships (pods/cohort)
  * compliance summary (counts / expiries)
  * latest interview status

Deliverable: People directory is functional and permission-controlled.

---

## Stage 5 — GQ Module (Independent Testing)

15. **Implement GQ offering management**

* `gq.listOfferings` (active only by default)
* optional: `gq.createOffering` (admin)

16. **Implement GQ attempt management**

* `gq.recordAttempt` (create/update attempt, status transitions)
* `gq.getUserAttempts(userId)`
* `gq.getLatestByOffering(userId)` (for 360 profile composition)

17. **Compute simple derived GQ status**

* `gq.computeStatus(userId)` (e.g., completed count, last taken date)

Deliverable: GQ exists as objective test record and can be displayed anywhere.

---

## Stage 6 — Learning Hub (Content + Modules + Completion)

18. **Implement learning content + module CRUD**

* create content, add multiple modules, reorder modules

19. **Implement assignment engine**

* assign content/module to:

  * user
  * pod
  * project
  * cohort
* compute effective assignments for a user (resolution rules)

20. **Implement completion tracking**

* user marks module complete
* admin override completion with reason (audit required)

21. **Reporting endpoints**

* learning progress by user
* completion by cohort/pod/project (permission scoped)

Deliverable: Learning system operational with assignments and tracking.

---

## Stage 7 — 360 Assessments (Form Submissions + Aggregation)

22. **Implement assessment period generation**

* `assessment.ensurePeriod(userId, year, month)`
* enforce uniqueness per user per month

23. **Implement assessment submission (form)**

* `assessment.saveDraft(periodId, raterId)` (autosave sections)
* `assessment.submit(periodId, raterId)`
* enforce: `UNIQUE(periodId, raterId)` (one submission per rater per period)

24. **Implement section scoring**

* create/update `assessment_section_score` per section
* validation rules (score ranges, required notes if needed)

25. **Aggregation job**

* `assessment.recalculateAggregate(periodId)`
* apply rater weights + role weights
* store output in `assessment_aggregate`

26. **360 Profile read model (composition endpoint)**

* `assessment.get360Profile(userId)` returns:

  * latest assessment aggregate + history
  * submissions (based on permissions)
  * intervention plans
  * **GQ latest by offering** (from Stage 5)

Deliverable: 360 is operational as a form submission workflow and renders combined with GQ.

---

## Stage 8 — Invoicing (Submission + Approval)

27. **Invoice submission**

* create draft, edit, submit
* attach evidence URLs

28. **Approval workflow**

* determine approver via:

  * reporting_relationship (invoice_approver)
  * and/or scoped permission checks
* approve/reject actions recorded in `invoice_approval`
* invoice status transitions enforced

29. **Invoice views**

* submitter view, approver queue, project/org summary

Deliverable: Internal invoicing submission and approval operational with audit.

---

## Stage 9 — Communications (Announcements + Notifications)

30. **Announcements**

* create draft, publish, archive
* target by domain/project/pod/cohort

31. **Notification engine**

* create in-app notifications on key events
* integrate email sending (stage-gated)
* store delivery timestamps/status

Deliverable: Announcements and event notifications working (in-app first).

---

## Stage 10 — Reporting + Exports

32. **Dashboard view saves**

* `dashboard.saveView(view_type, filters)`
* `dashboard.loadView(id)`

33. **Report exports**

* generate PDF (server-side)
* store file reference in `report_export`
* audit export events

Deliverable: saved views + exportability.

---

# Cross-cutting implementation standards (apply in every stage)

* All write endpoints:

  1. authenticate
  2. authorize
  3. validate (zod)
  4. write db
  5. write audit log
* Use “service layer” modules to avoid tRPC procedures becoming large.
* Define shared enums/types in a single package to prevent drift.
* Implement consistent pagination/filter pattern for list endpoints.
* Add test coverage for:

  * authz scope evaluation
  * status transitions (invoice + assessment)
  * membership effective dating rules

