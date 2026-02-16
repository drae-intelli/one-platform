# Intellibus Platform — Functional Areas Registry (Canonical)
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This registry defines the canonical `functional_area` keys used by the authorization system.
It specifies: purpose, supported actions (levels), default scope expectations, and example use cases.

Rules:
- All permission checks MUST reference a key defined in this registry.
- New functional areas MUST be added here before being used in code or data.
- Each functional area is evaluated using the shared scope model: `self | organization | domain | project | delivery_pod | cohort`.

Legend:
- **Levels**: view, create, edit, approve, admin (and optional none)
- **Scope**:
  - **Typical**: most common scope boundary for assignment
  - **Allowed**: scope types permitted for assignment (validation policy)

---

## 1. Governance & Administration

### 1.1 `governance.permissions`
**Purpose:** Manage permission assignments (create, modify, revoke).  
**Levels:** view, create, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization, domain *(optional: project)*  
**Examples:**
- Grant a user `invoice.approval:approve` for a project.
- Revoke access for a departing contractor.

---

### 1.2 `governance.audit`
**Purpose:** Read access to audit logs and traceability records.  
**Levels:** view, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization, domain, project  
**Examples:**
- Investigate invoice approval actions for a project.
- Review all permission changes in the last 30 days.

---

### 1.3 `governance.structure`
**Purpose:** Manage structural entities and lifecycle (organization/domain/project/pod/cohort).  
**Levels:** view, create, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization, domain  
**Examples:**
- Create a new Domain (e.g., “Ops/Resources”).
- Create and archive projects and delivery pods.

---

## 2. Organization Structure & Membership

### 2.1 `delivery.membership`
**Purpose:** Manage delivery pod membership records (assign/end/change utilization).  
**Levels:** view, create, edit, admin  
**Typical Scope:** project or delivery_pod  
**Allowed Scope:** organization, domain, project, delivery_pod  
**Examples:**
- Assign an engineer to a pod effective Monday.
- End a membership with an effective_to date.

---

### 2.2 `academy.cohort_membership`
**Purpose:** Manage Academy cohort membership records.  
**Levels:** view, create, edit, admin  
**Typical Scope:** cohort  
**Allowed Scope:** organization, domain, cohort  
**Examples:**
- Add a student to Cohort 3.
- End cohort membership at graduation.

---

## 3. People (Directory, Profile, Compliance)

### 3.1 `people.profile`
**Purpose:** View and edit non-sensitive person profile fields.  
**Levels:** view, edit, admin *(optional: create via upsert)*  
**Typical Scope:** organization/domain  
**Allowed Scope:** self, organization, domain, project, delivery_pod, cohort  
**Examples:**
- Allow users to update their own work email and contact number.
- Allow leads to edit profiles for their pods.

---

### 3.2 `people.emergency_contact`
**Purpose:** View and manage emergency contact data.  
**Levels:** view, edit, admin  
**Typical Scope:** self (or organization for HR)  
**Allowed Scope:** self, organization, domain  
**Examples:**
- A user updates their emergency contact.
- HR updates emergency contact for an employee.

---

### 3.3 `people.compliance`
**Purpose:** Manage compliance record lifecycle (NDA, drug test, background check, work order).  
**Levels:** view, create, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization, domain, project *(optional)*  
**Examples:**
- Update “Background Check” status to complete with evidence.
- Track Work Order end date and signed status.

---

### 3.4 `people.interview`
**Purpose:** Manage interview records and interview pipeline statuses.  
**Levels:** view, create, edit, admin  
**Typical Scope:** organization/domain  
**Allowed Scope:** organization, domain, project *(optional)*  
**Examples:**
- Set interview status to `feedback_pending`.
- Record interviewer feedback and final recommendation.

---

### 3.5 `people.health`
**Purpose:** Manage restricted health disclosure fields (allergies, dietary restrictions, medical conditions).  
**Levels:** view, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** self *(optional)*, organization  
**Examples:**
- Restricted administrators view allergy info for onsite events.
- User updates dietary restrictions (only if self is permitted).

**Security Note:** This functional area should be treated as highly restricted and excluded from broad scopes by default.

---

## 4. GQ Testing (Objective Skill Assessment)

### 4.1 `gq.offerings`
**Purpose:** Manage the catalog of GQ tests offered by the organization.  
**Levels:** view, create, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization  
**Examples:**
- Add “ReactJs” and “SQL” offerings.
- Deactivate an outdated offering.

---

### 4.2 `gq.attempts`
**Purpose:** Create and view GQ attempts (test instances) and record results.  
**Levels:** view, create, edit, admin  
**Typical Scope:** self  
**Allowed Scope:** self, organization, domain, cohort, project *(optional)*  
**Examples:**
- User records completion of “AWS” test with score.
- Admin imports test results for a cohort.

---

## 5. Learning Hub

### 5.1 `learning.content`
**Purpose:** Manage learning content containers (title, program, lifecycle).  
**Levels:** view, create, edit, admin  
**Typical Scope:** domain/organization  
**Allowed Scope:** organization, domain  
**Examples:**
- Create “RPM Training Track” content in Client Delivery program.
- Publish/Archive learning content.

---

### 5.2 `learning.modules`
**Purpose:** Manage modules under learning content (links, docs, videos).  
**Levels:** view, create, edit, admin  
**Typical Scope:** domain/organization  
**Allowed Scope:** organization, domain  
**Examples:**
- Add multiple modules to one content item.
- Reorder modules via sortOrder.

---

### 5.3 `learning.assignments`
**Purpose:** Assign learning content/modules to users or groups (pods/cohorts/projects).  
**Levels:** view, create, edit, admin  
**Typical Scope:** cohort/project/delivery_pod  
**Allowed Scope:** organization, domain, project, delivery_pod, cohort  
**Examples:**
- Assign a module to a specific pod.
- Assign a content track to a cohort with due dates.

---

### 5.4 `learning.completions`
**Purpose:** Track completion status per user per module; allow overrides.  
**Levels:** view, edit, admin  
**Typical Scope:** self (for marking completion), cohort/project (for oversight)  
**Allowed Scope:** self, organization, domain, project, delivery_pod, cohort  
**Examples:**
- User marks module complete.
- Admin resets completion with override reason.

---

## 6. 360 Assessments

### 6.1 `assessment.periods`
**Purpose:** Create/ensure monthly assessment periods per person.  
**Levels:** view, create, admin  
**Typical Scope:** organization/domain  
**Allowed Scope:** organization, domain, project *(optional)*  
**Examples:**
- Ensure monthly period exists before creating a submission.
- Batch-generate periods for a cohort.

---

### 6.2 `assessment.submissions`
**Purpose:** Create/save/submit 360 assessment form submissions.  
**Levels:** view, create, edit, admin  
**Typical Scope:** domain/project/delivery_pod  
**Allowed Scope:** self, organization, domain, project, delivery_pod, cohort  
**Examples:**
- Coach submits a 360 assessment for a student.
- Team lead submits the required monthly assessment for direct reports.

---

### 6.3 `assessment.aggregation`
**Purpose:** Manage recalculation of assessment aggregates and job-ready scoring.  
**Levels:** view, admin  
**Typical Scope:** organization/domain  
**Allowed Scope:** organization, domain  
**Examples:**
- Recalculate aggregates after submission changes.
- Validate job-ready banding for reporting.

---

### 6.4 `assessment.interventions`
**Purpose:** Manage intervention plans tied to a period (support needs and actions).  
**Levels:** view, create, edit, admin  
**Typical Scope:** domain/project  
**Allowed Scope:** organization, domain, project, delivery_pod, cohort  
**Examples:**
- Create a skill sprint plan for a developing contributor.
- Mark intervention as completed.

---

### 6.5 `assessment.reports`
**Purpose:** Read 360 profile compositions and export reports (PDF).  
**Levels:** view, admin *(optional: create for export)*  
**Typical Scope:** self (view own profile) and domain/org (leadership views)  
**Allowed Scope:** self, organization, domain, project, delivery_pod, cohort  
**Examples:**
- View a person’s latest job-ready score and history.
- Export the monthly 360 report to PDF.

---

## 7. Invoicing

### 7.1 `invoice.submission`
**Purpose:** Create/edit/submit invoices.  
**Levels:** view, create, edit, admin  
**Typical Scope:** self and project  
**Allowed Scope:** self, organization, domain, project, delivery_pod  
**Examples:**
- Submit an invoice for the week.
- Revise rejected invoice back to draft.

---

### 7.2 `invoice.approval`
**Purpose:** Approve/reject submitted invoices and view approval queue.  
**Levels:** view, approve, admin  
**Typical Scope:** project (or organization for finance)  
**Allowed Scope:** organization, domain, project  
**Examples:**
- Team lead approves invoices for a project.
- Finance approves across the organization.

---

### 7.3 `invoice.reports`
**Purpose:** View invoice reporting and generate exports.  
**Levels:** view, admin *(optional: create for export)*  
**Typical Scope:** organization  
**Allowed Scope:** organization, domain, project  
**Examples:**
- Export invoice PDF.
- View invoicing totals by project.

---

## 8. Communications

### 8.1 `comms.announcements`
**Purpose:** Create/publish/archive announcements with targeting.  
**Levels:** view, create, edit, admin  
**Typical Scope:** domain/organization  
**Allowed Scope:** organization, domain, project, delivery_pod, cohort  
**Examples:**
- Publish an announcement to Academy cohort.
- Archive expired announcements.

---

### 8.2 `comms.notifications`
**Purpose:** Manage notification templates and delivery configuration.  
**Levels:** view, edit, admin  
**Typical Scope:** organization  
**Allowed Scope:** organization  
**Examples:**
- Enable/disable templates for invoice submission events.
- Update email subject/body templates.

---

## 9. Analytics & Reporting

### 9.1 `analytics.dashboard_views`
**Purpose:** Save and manage dashboard views (filters + dataset binding).  
**Levels:** view, edit, admin  
**Typical Scope:** self  
**Allowed Scope:** self *(primary)*, organization *(admin override)*  
**Examples:**
- User saves a “My Cohort Progress” dashboard view.
- Admin creates a shared view for leadership.

---

### 9.2 `analytics.exports`
**Purpose:** Generate and track export artifacts (PDF and other).  
**Levels:** view, create, admin  
**Typical Scope:** self (export history) and organization (controls)  
**Allowed Scope:** self, organization, domain  
**Examples:**
- Generate a 360 report export.
- List exports generated by the current user.

---

## 10. Registry Governance

### 10.1 Adding a New Functional Area
A new `functional_area` MUST include:
- Key string (namespaced, e.g., `module.actionGroup`)
- Purpose statement
- Levels supported
- Typical scope
- Allowed scopes
- Minimum two examples

### 10.2 Deprecation Policy
- Deprecated keys MUST remain valid for read-only evaluation until removed via migration plan.
- Router procedures must stop referencing deprecated keys before removal.

---
