# Intellibus Platform — Authorization Specification (Function-Based Access Control)
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This document defines the canonical authorization (AuthZ) rules for the Intellibus Platform.  
The platform uses a **function-based** capability model rather than role-based access control.

---

## 1. Objectives

1. Define a consistent authorization model across all modules.
2. Provide a deterministic evaluation algorithm for all API procedures.
3. Enable scalable delegation of access using structural scopes (organization/domain/project/pod/cohort/self).
4. Ensure sensitive modules are permission-gated and auditable.

---

## 2. Core Concepts

### 2.1 Permission Assignment
Authorization is determined using `permission_assignment` records:

- `functional_area` — the capability group (e.g., invoicing, 360, learning)
- `level` — the access level required
- `scope_type` — structural boundary of evaluation
- `scope_id` — target entity within the boundary (null only for self scope)
- `effective_from` / `effective_to` — validity window

### 2.2 Function-Based Model
Permissions grant the ability to perform actions within a functional area, subject to a scope boundary.  
Roles are not used as a primary authorization mechanism.

---

## 3. Permission Levels (Canonical)

Permission level is ordered from lowest to highest. Higher levels imply lower levels within the same functional area and scope.

| Level | Meaning |
|---|---|
| none | Explicit denial (optional; only used if implementing deny rules) |
| view | Read access |
| create | Ability to create records |
| edit | Ability to modify existing records |
| approve | Ability to approve/reject within workflows |
| admin | Full administrative control for the functional area and scope |

**Implication rule:** `admin > approve > edit > create > view`  
Example: `edit` implies `view`.

---

## 4. Scope Model (Canonical)

### 4.1 Scope Types
Scope types represent the evaluation boundary.

| scope_type | Meaning |
|---|---|
| self | Applies only to the requesting user’s own records |
| organization | Applies within a specific organization/client |
| domain | Applies within a domain (e.g., Academy, Client Delivery) |
| project | Applies within a specific project |
| delivery_pod | Applies within a specific delivery pod |
| cohort | Applies within a specific cohort |

### 4.2 Scope Identifier
`scope_id` must reference the entity identifier implied by `scope_type`.

- organization → `organization.id`
- domain → `domain.id`
- project → `project.id`
- delivery_pod → `delivery_pod.id`
- cohort → `cohort.id`
- self → `NULL` (canonical rule)

### 4.3 Scope Inheritance / Cascading
Some scopes cascade to subordinate entities. Cascading is implemented in the authorization service (not via database inheritance).

| Granted Scope | Grants access to |
|---|---|
| organization | all domains/projects/pods/cohorts under the organization (where applicable) |
| domain | all projects/pods under the domain |
| project | the project and its pods |
| delivery_pod | that pod only |
| cohort | that cohort only |
| self | the user’s own records only |

**Note:** Cohorts are Academy constructs and are not necessarily children of organization/domain in all contexts. Cohort checks must be performed directly by membership where applicable.

---

## 5. Functional Areas (Canonical)

Functional areas are the stable keys used for permission assignments.

### 5.1 Governance / Administration
- `governance.permissions` — manage permission assignments
- `governance.audit` — view audit logs
- `governance.structure` — manage org structure (domains/projects/pods/cohorts)

### 5.2 People & Compliance
- `people.profile` — person profile (non-sensitive)
- `people.emergency_contact` — emergency contacts
- `people.compliance` — compliance records
- `people.interview` — interview records and pipeline statuses
- `people.health` — sensitive health disclosures (restricted functional area)

### 5.3 Delivery / Structure Membership
- `delivery.membership` — manage pod membership and utilization
- `academy.cohort_membership` — manage cohort membership

### 5.4 GQ Testing
- `gq.offerings` — manage GQ offering catalog
- `gq.attempts` — create/update GQ attempts and view results

### 5.5 Learning Hub
- `learning.content` — create/edit learning content containers
- `learning.modules` — create/edit learning modules
- `learning.assignments` — assign content/modules to target entities
- `learning.completions` — record/override completion states

### 5.6 360 Assessments
- `assessment.periods` — create/ensure assessment periods
- `assessment.submissions` — draft/submit assessments
- `assessment.aggregation` — recalculate and manage aggregates
- `assessment.interventions` — create/manage intervention plans
- `assessment.reports` — export/report access (PDF)

### 5.7 Invoicing
- `invoice.submission` — create/edit/submit invoices
- `invoice.approval` — approve/reject invoices
- `invoice.reports` — reporting/export access

### 5.8 Communications
- `comms.announcements` — create/publish announcements
- `comms.notifications` — view/manage notifications and templates

### 5.9 Analytics & Reporting
- `analytics.dashboard_views` — manage saved dashboard views
- `analytics.exports` — generate exports

---

## 6. Authorization Evaluation Algorithm (Canonical)

All API procedures MUST evaluate authorization using the following steps.

### Step 1 — Authenticate
- Identify user from session.
- If unauthenticated: reject.

### Step 2 — Identify Required Capability
Each procedure declares:
- `required_functional_area`
- `required_level`
- `target_context` (scope resolution inputs)

### Step 3 — Retrieve Candidate Permissions
Load all `permission_assignment` records for the user where:
- `functional_area == required_functional_area`
- permission is currently effective:
  - `effective_from <= today`
  - `effective_to IS NULL OR effective_to >= today`

### Step 4 — Evaluate Level
Filter candidate permissions where:
- `permission.level >= required_level`

### Step 5 — Resolve Target Scope
The request must provide sufficient context to compute the target entity boundary.

Examples:
- invoice approval requires invoice → project_id, organization_id
- assessment view requires assessed user → active pods/projects/domains and cohort (if applicable)
- learning assignment requires target_type + target_id

### Step 6 — Scope Match Decision
Authorization is allowed if ANY permission satisfies one of the following:

**A) Exact scope match**
- `permission.scope_type == target_scope_type`
- `permission.scope_id == target_scope_id`

**B) Parent scope match via inheritance**
A parent scope matches if the target entity is within the permission boundary.

Example:
- permission: `(organization, orgA)`
- target: `(project, projectX)` where `projectX.organization_id == orgA`

### Step 7 — Audit Requirement
If the procedure performs a mutation and the functional area requires audit logging, the system MUST emit an `audit_log` record.

---

## 7. Scope Resolution Rules (By Entity Type)

This section defines how target entities are mapped to scope boundaries.

### 7.1 Organization scope checks
A permission scoped to `organization` matches if:
- `target.organization_id == permission.scope_id`

Applicable targets:
- project, invoice, learning content (when tied), announcements targeted to org

### 7.2 Domain scope checks
A permission scoped to `domain` matches if:
- `target.domain_id == permission.scope_id`

Applicable targets:
- project, delivery_pod, learning content (when tied), assessment contexts

### 7.3 Project scope checks
A permission scoped to `project` matches if:
- `target.project_id == permission.scope_id` OR `target.id == permission.scope_id` (when target is the project)

Applicable targets:
- delivery_pod, invoice, learning assignments (target=project)

### 7.4 Delivery pod scope checks
A permission scoped to `delivery_pod` matches if:
- `target.delivery_pod_id == permission.scope_id` OR `target.id == permission.scope_id` (when target is the pod)

Applicable targets:
- pod membership changes, pod-level learning assignments, pod reporting

### 7.5 Cohort scope checks
A permission scoped to `cohort` matches if:
- `target.cohort_id == permission.scope_id` OR `target.id == permission.scope_id` (when target is the cohort)

Applicable targets:
- cohort membership changes, cohort-level learning assignments

### 7.6 Self scope checks
A permission scoped to `self` matches if:
- target user id == request user id

Applicable targets:
- user editing own profile fields (as allowed)
- self-submission for 360 (if permitted)
- self invoice submission (as allowed)

---

## 8. Deny vs Allow Policy (Canonical)

### 8.1 Default Policy
- Default is **deny** unless an allow permission exists.

### 8.2 Explicit Deny (Optional)
The `none` level may be used for explicit deny rules only if implemented consistently.
If explicit deny is implemented, deny evaluation must occur before allow resolution.

**Recommendation (v1):** omit explicit deny for simplicity.

---

## 9. Module-Specific Authorization Rules (Normative)

### 9.1 People & Sensitive Data
- `people.health` must be restricted to specifically authorized users.
- `people.emergency_contact` should be restricted (not publicly viewable across org by default).

### 9.2 360 Assessments
- Submission creation requires `assessment.submissions:create` scoped to:
  - `self` (self submissions) and/or
  - appropriate domain/project/pod scopes (for evaluators)
- Viewing submissions is permission-scoped; raters may view their own submissions.
- The assessed user may view their aggregate by default if granted `assessment.reports:view` with `self` scope.

### 9.3 Invoicing
- Invoice submission:
  - submitters require `invoice.submission:create/edit` with `self` scope at minimum.
- Invoice approval:
  - approvers require `invoice.approval:approve` scoped to the relevant boundary (project/org/domain).
  - reporting_relationship (`invoice_approver`) may be used for routing, but does not replace permission checks unless explicitly defined.

### 9.4 Learning
- Completion marking:
  - users can mark their own completion with `learning.completions:edit` scoped to `self`.
- Overrides require:
  - `learning.completions:admin` scoped to the relevant boundary.

### 9.5 Governance
- Editing permission assignments requires `governance.permissions:admin` scoped appropriately.
- Viewing audit logs requires `governance.audit:view` scoped appropriately.

---

## 10. Conflict Resolution

When multiple permissions match:
1. Select the permission with the highest `level`.
2. If equal levels, prefer the most specific scope:
   - delivery_pod > project > domain > organization > self (context-dependent)
3. If still tied, select the permission with the most recent `effective_from`.

**Note:** This applies only if the system needs to determine “which permission granted access” for audit metadata. Authorization itself is granted if any valid permission matches.

---

## 11. Required Audit Actions (Minimum Set)

The following actions MUST be logged in `audit_log`:

- `permission.created`, `permission.updated`, `permission.revoked`
- `reporting_relationship.created`, `reporting_relationship.updated`, `reporting_relationship.ended`
- `delivery_pod_membership.created`, `delivery_pod_membership.updated`, `delivery_pod_membership.ended`
- `cohort_membership.created`, `cohort_membership.updated`, `cohort_membership.ended`

- `assessment.submission.saved_draft`
- `assessment.submission.submitted`
- `assessment.aggregate.calculated`
- `assessment.intervention.created`, `assessment.intervention.updated`

- `invoice.created`, `invoice.updated`, `invoice.submitted`
- `invoice.approved`, `invoice.rejected`

- `learning.content.created`, `learning.content.updated`
- `learning.assignment.created`, `learning.assignment.updated`
- `learning.completion.completed`
- `learning.completion.overridden`

- `export.generated`

---

## 12. Implementation Requirements

1. Authorization must be centralized in a shared service used by all routers.
2. Each tRPC procedure must declare:
   - functional_area
   - required_level
   - target context resolution logic
3. Mutations must emit audit logs.
4. Permission assignment changes must be restricted to governance admins.

---

## 13. Open Configuration Items (Must Be Finalized)

The following items require final confirmation to fully lock implementation:

1. Canonical list of functional areas (final enumeration)
2. Whether explicit deny (`none`) is implemented
3. Which modules allow self-service default permissions (e.g., self profile edit)
4. Scope inheritance for cohorts (if domain/org inheritance applies, or cohort-only)
5. Whether `reporting_relationship` ever grants implicit approval rights without permission records (recommended: no)

---
