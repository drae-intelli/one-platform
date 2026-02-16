````markdown
# Intellibus Platform — API Contract Specification (tRPC Router-by-Router)
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This document defines the canonical API contract for the Intellibus Platform backend using tRPC.
It specifies routers, procedures, inputs, outputs, authorization requirements, and audit behavior.

Conventions:
- All procedures MUST: authenticate → authorize → validate → mutate/read → (audit if mutation)
- Inputs are expressed as Zod-like shapes for clarity.
- Outputs are the minimum canonical shape; implementations may add non-breaking fields.

---

## 0. Common Types & Conventions

### 0.1 Paging
**Input**
```ts
{ cursor?: string; limit?: number } // default limit=25, max=100
````

**Output**

```ts
{ items: T[]; nextCursor?: string }
```

### 0.2 Standard Entity References

```ts
type Id = string; // uuid
type ISODate = string; // YYYY-MM-DD
type ISODateTime = string; // RFC3339 / ISO
```

### 0.3 Authorization Declaration Pattern (Normative)

Each procedure must define:

* `functional_area` (string key)
* `required_level` (view/create/edit/approve/admin)
* `scope_context` (how scope is resolved for the target entity)

### 0.4 Audit Policy (Normative)

* All mutations emit audit logs.
* Audit action keys must match the Workflow spec.

---

# 1. Router: `auth`

Purpose: session introspection and user bootstrap behavior.

## 1.1 `auth.me`

* **AuthZ:** authenticated only
* **Audit:** none

**Input**

```ts
{}
```

**Output**

```ts
{
  user: { id: Id; email: string; displayName: string; status: "active"|"inactive"|"archived" };
}
```

## 1.2 `auth.logout`

* **AuthZ:** authenticated only
* **Audit:** none

**Input**

```ts
{}
```

**Output**

```ts
{ ok: true }
```

---

# 2. Router: `governance`

Purpose: permissions, audit log viewing, and core governance operations.

## 2.1 `governance.permissions.listByUser`

* **AuthZ:** `governance.permissions:view` scoped to organization/domain (as configured)
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  assignments: Array<{
    id: Id;
    functionalArea: string;
    level: "none"|"view"|"create"|"edit"|"approve"|"admin";
    scopeType: "self"|"organization"|"domain"|"project"|"delivery_pod"|"cohort";
    scopeId: Id|null;
    effectiveFrom: ISODate;
    effectiveTo?: ISODate|null;
  }>;
}
```

## 2.2 `governance.permissions.upsert`

* **AuthZ:** `governance.permissions:admin`
* **Audit:** `permission.created` or `permission.updated`

**Input**

```ts
{
  id?: Id; // if present updates; otherwise creates
  userId: Id;
  functionalArea: string;
  level: "view"|"create"|"edit"|"approve"|"admin"|"none";
  scopeType: "self"|"organization"|"domain"|"project"|"delivery_pod"|"cohort";
  scopeId?: Id|null; // required unless scopeType=self
  effectiveFrom: ISODate;
  effectiveTo?: ISODate|null;
}
```

**Output**

```ts
{ assignmentId: Id }
```

## 2.3 `governance.permissions.revoke`

* **AuthZ:** `governance.permissions:admin`
* **Audit:** `permission.revoked`

**Input**

```ts
{ id: Id; revokeAt?: ISODate } // default revokeAt=today; sets effective_to
```

**Output**

```ts
{ ok: true }
```

## 2.4 `governance.audit.search`

* **AuthZ:** `governance.audit:view` (scoped)
* **Audit:** none

**Input**

```ts
{
  entityType?: string;
  entityId?: Id;
  actorUserId?: Id;
  actionPrefix?: string; // e.g., "invoice."
  timeFrom?: ISODateTime;
  timeTo?: ISODateTime;
  cursor?: string;
  limit?: number;
}
```

**Output**

```ts
{
  items: Array<{
    id: Id;
    occurredAt: ISODateTime;
    actorUserId?: Id|null;
    action: string;
    entityType: string;
    entityId: Id;
    oldValue?: any;
    newValue?: any;
    metadata?: any;
  }>;
  nextCursor?: string;
}
```

---

# 3. Router: `structure`

Purpose: organization / domain / project / pod / cohort management.

## 3.1 `structure.domain.list`

* **AuthZ:** `governance.structure:view`
* **Audit:** none

**Input**

```ts
{ includeArchived?: boolean }
```

**Output**

```ts
{ domains: Array<{ id: Id; name: string; status: "active"|"archived" }> }
```

## 3.2 `structure.domain.create`

* **AuthZ:** `governance.structure:create`
* **Audit:** `domain.created`

**Input**

```ts
{ name: string }
```

**Output**

```ts
{ domainId: Id }
```

## 3.3 `structure.domain.archive`

* **AuthZ:** `governance.structure:admin`
* **Audit:** `domain.archived`

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{ ok: true }
```

---

## 3.4 `structure.organization.list`

* **AuthZ:** `governance.structure:view`
* **Audit:** none

**Input**

```ts
{ includeArchived?: boolean }
```

**Output**

```ts
{
  organizations: Array<{ id: Id; name: string; type: "internal"|"client"|"partner"; status: "active"|"archived" }>;
}
```

## 3.5 `structure.organization.create`

* **AuthZ:** `governance.structure:create`
* **Audit:** `organization.created`

**Input**

```ts
{ name: string; type: "internal"|"client"|"partner" }
```

**Output**

```ts
{ organizationId: Id }
```

---

## 3.6 `structure.project.list`

* **AuthZ:** `governance.structure:view` (scoped)
* **Audit:** none

**Input**

```ts
{
  organizationId?: Id;
  domainId?: Id;
  status?: "planned"|"active"|"paused"|"completed"|"archived";
  cursor?: string;
  limit?: number;
}
```

**Output**

```ts
{
  items: Array<{
    id: Id;
    name: string;
    status: "planned"|"active"|"paused"|"completed"|"archived";
    organizationId: Id;
    domainId: Id;
    startDate?: ISODate|null;
    endDate?: ISODate|null;
    externalRef?: string|null;
  }>;
  nextCursor?: string;
}
```

## 3.7 `structure.project.create`

* **AuthZ:** `governance.structure:create` (scoped to org/domain)
* **Audit:** `project.created`

**Input**

```ts
{
  organizationId: Id;
  domainId: Id;
  name: string;
  status?: "planned"|"active";
  startDate?: ISODate|null;
  endDate?: ISODate|null;
  description?: string|null;
  externalRef?: string|null;
}
```

**Output**

```ts
{ projectId: Id }
```

## 3.8 `structure.project.update`

* **AuthZ:** `governance.structure:edit` (project scope or above)
* **Audit:** `project.updated`

**Input**

```ts
{
  id: Id;
  patch: Partial<{
    name: string;
    status: "planned"|"active"|"paused"|"completed"|"archived";
    startDate: ISODate|null;
    endDate: ISODate|null;
    description: string|null;
    externalRef: string|null;
  }>;
}
```

**Output**

```ts
{ ok: true }
```

---

## 3.9 `structure.pod.listByProject`

* **AuthZ:** `governance.structure:view` (project scope or above)
* **Audit:** none

**Input**

```ts
{ projectId: Id; includeArchived?: boolean }
```

**Output**

```ts
{
  pods: Array<{ id: Id; projectId: Id; name: string; status: "active"|"inactive"|"archived" }>;
}
```

## 3.10 `structure.pod.create`

* **AuthZ:** `governance.structure:create` (project scope or above)
* **Audit:** `delivery_pod.created`

**Input**

```ts
{ projectId: Id; name: string; effectiveFrom: ISODate; effectiveTo?: ISODate|null }
```

**Output**

```ts
{ deliveryPodId: Id }
```

## 3.11 `structure.pod.update`

* **AuthZ:** `governance.structure:edit`
* **Audit:** `delivery_pod.updated`

**Input**

```ts
{
  id: Id;
  patch: Partial<{
    name: string;
    status: "active"|"inactive"|"archived";
    effectiveFrom: ISODate;
    effectiveTo: ISODate|null;
  }>;
}
```

**Output**

```ts
{ ok: true }
```

---

## 3.12 `structure.cohort.list`

* **AuthZ:** `governance.structure:view` (domain scope or above)
* **Audit:** none

**Input**

```ts
{ includeArchived?: boolean }
```

**Output**

```ts
{
  cohorts: Array<{ id: Id; name: string; status: "active"|"archived"; startDate?: ISODate|null; endDate?: ISODate|null }>;
}
```

## 3.13 `structure.cohort.create`

* **AuthZ:** `governance.structure:create`
* **Audit:** `cohort.created`

**Input**

```ts
{ name: string; startDate?: ISODate|null; endDate?: ISODate|null }
```

**Output**

```ts
{ cohortId: Id }
```

## 3.14 `structure.cohort.update`

* **AuthZ:** `governance.structure:edit`
* **Audit:** `cohort.updated`

**Input**

```ts
{ id: Id; patch: Partial<{ name: string; status: "active"|"archived"; startDate: ISODate|null; endDate: ISODate|null }> }
```

**Output**

```ts
{ ok: true }
```

---

# 4. Router: `membership`

Purpose: membership operations (pods and cohorts).

## 4.1 `membership.pod.assign`

* **AuthZ:** `delivery.membership:create` (pod scope or above)
* **Audit:** `delivery_pod_membership.created`

**Input**

```ts
{
  deliveryPodId: Id;
  userId: Id;
  memberRole?: "member"|"lead";
  utilizationPct?: number|null; // 0..100
  effectiveFrom: ISODate;
}
```

**Output**

```ts
{ membershipId: Id }
```

## 4.2 `membership.pod.end`

* **AuthZ:** `delivery.membership:edit`
* **Audit:** `delivery_pod_membership.ended`

**Input**

```ts
{ membershipId: Id; effectiveTo: ISODate }
```

**Output**

```ts
{ ok: true }
```

## 4.3 `membership.cohort.add`

* **AuthZ:** `academy.cohort_membership:create` (cohort scope or above)
* **Audit:** `cohort_membership.created`

**Input**

```ts
{ cohortId: Id; userId: Id; effectiveFrom: ISODate }
```

**Output**

```ts
{ membershipId: Id }
```

## 4.4 `membership.cohort.end`

* **AuthZ:** `academy.cohort_membership:edit`
* **Audit:** `cohort_membership.ended`

**Input**

```ts
{ membershipId: Id; effectiveTo: ISODate }
```

**Output**

```ts
{ ok: true }
```

---

# 5. Router: `people`

Purpose: people directory + profile + compliance + sensitive info.

## 5.1 `people.list`

* **AuthZ:** `people.profile:view` (scoped)
* **Audit:** none

**Input**

```ts
{
  domainId?: Id;
  projectId?: Id;
  deliveryPodId?: Id;
  cohortId?: Id;
  search?: string; // name/email
  cursor?: string;
  limit?: number;
}
```

**Output**

```ts
{
  items: Array<{
    userId: Id;
    fullName: string;
    photoUrl?: string|null;
    roleTitle?: string|null;
    engagementType?: string|null;
    workEmail?: string|null;
    personalEmail?: string|null;
  }>;
  nextCursor?: string;
}
```

## 5.2 `people.getProfile`

* **AuthZ:** `people.profile:view` (scoped) OR `people.profile:view` with self scope for own record
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  profile: {
    userId: Id;
    fullName: string;
    photoUrl?: string|null;
    engagementType?: string|null;
    roleTitle?: string|null;
    availabilityText?: string|null;
    availabilityHoursPerWeek?: number|null;
    personalEmail?: string|null;
    workEmail?: string|null;
    contactNumber?: string|null;
    homeLocation?: string|null;
    workLocation?: string|null;
    parish?: string|null;
    dob?: ISODate|null;
    resumeUrl?: string|null;
    fieldOfStudy?: string|null;
    primaryTechStack?: string|null;
    slidewareUrl?: string|null;
    predictiveIndex?: string|null;
  };
}
```

## 5.3 `people.upsertProfile`

* **AuthZ:** `people.profile:edit` (scoped) OR `people.profile:edit` self scope for own record (policy-based)
* **Audit:** `people.profile.updated`

**Input**

```ts
{
  userId: Id;
  patch: Partial<{
    fullName: string;
    photoUrl: string|null;
    engagementType: string|null;
    roleTitle: string|null;
    availabilityText: string|null;
    availabilityHoursPerWeek: number|null;
    personalEmail: string|null;
    workEmail: string|null;
    contactNumber: string|null;
    homeLocation: string|null;
    workLocation: string|null;
    parish: string|null;
    dob: ISODate|null;
    resumeUrl: string|null;
    fieldOfStudy: string|null;
    primaryTechStack: string|null;
    slidewareUrl: string|null;
    predictiveIndex: string|null;
  }>;
}
```

**Output**

```ts
{ ok: true }
```

## 5.4 `people.emergency.list`

* **AuthZ:** `people.emergency_contact:view` (scoped) or self
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  contacts: Array<{ id: Id; name: string; phone: string; relationship: string; isPrimary: boolean }>;
}
```

## 5.5 `people.emergency.upsert`

* **AuthZ:** `people.emergency_contact:edit` (scoped) or self (policy-based)
* **Audit:** `people.emergency_contact.updated`

**Input**

```ts
{
  id?: Id;
  userId: Id;
  name: string;
  phone: string;
  relationship: string;
  isPrimary: boolean;
}
```

**Output**

```ts
{ contactId: Id }
```

## 5.6 `people.health.get`

* **AuthZ:** `people.health:view` (restricted)
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  health: { foodAllergies?: string|null; dietaryRestrictions?: string|null; medicalConditions?: string|null };
}
```

## 5.7 `people.health.update`

* **AuthZ:** `people.health:edit` (restricted)
* **Audit:** `people.health.updated`

**Input**

```ts
{
  userId: Id;
  patch: { foodAllergies?: string|null; dietaryRestrictions?: string|null; medicalConditions?: string|null };
}
```

**Output**

```ts
{ ok: true }
```

## 5.8 `people.compliance.list`

* **AuthZ:** `people.compliance:view` (scoped)
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  records: Array<{
    id: Id;
    complianceType: string;
    status: "not_required"|"required"|"in_progress"|"complete"|"expired"|"rejected";
    effectiveDate?: ISODate|null;
    expiryDate?: ISODate|null;
    evidenceUrl?: string|null;
    notes?: string|null;
  }>;
}
```

## 5.9 `people.compliance.upsert`

* **AuthZ:** `people.compliance:edit` (scoped)
* **Audit:** `people.compliance.updated`

**Input**

```ts
{
  id?: Id;
  userId: Id;
  complianceType: string;
  status: "not_required"|"required"|"in_progress"|"complete"|"expired"|"rejected";
  effectiveDate?: ISODate|null;
  expiryDate?: ISODate|null;
  evidenceUrl?: string|null;
  notes?: string|null;
}
```

**Output**

```ts
{ recordId: Id }
```

## 5.10 `people.interview.list`

* **AuthZ:** `people.interview:view` (scoped)
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  interviews: Array<{
    id: Id;
    status: "scheduled"|"completed"|"feedback_pending"|"recommended"|"not_recommended"|"on_hold"|"cancelled";
    interviewerUserId?: Id|null;
    interviewerName?: string|null;
    feedback?: string|null;
    interviewedAt?: ISODateTime|null;
  }>;
}
```

## 5.11 `people.interview.upsert`

* **AuthZ:** `people.interview:edit` (scoped)
* **Audit:** `interview.updated` (and/or status-specific actions per workflow)

**Input**

```ts
{
  id?: Id;
  userId: Id;
  interviewerUserId?: Id|null;
  interviewerName?: string|null;
  status: "scheduled"|"completed"|"feedback_pending"|"recommended"|"not_recommended"|"on_hold"|"cancelled";
  feedback?: string|null;
  interviewedAt?: ISODateTime|null;
}
```

**Output**

```ts
{ interviewId: Id }
```

---

# 6. Router: `gq`

Purpose: offerings and attempts.

## 6.1 `gq.offerings.list`

* **AuthZ:** `gq.offerings:view`
* **Audit:** none

**Input**

```ts
{ includeInactive?: boolean }
```

**Output**

```ts
{ offerings: Array<{ id: Id; name: string; category?: string|null; isActive: boolean }> }
```

## 6.2 `gq.attempts.listByUser`

* **AuthZ:** `gq.attempts:view` (scoped) or self
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  attempts: Array<{
    id: Id;
    gqOfferingId: Id;
    attemptNumber: number;
    status: "not_started"|"in_progress"|"completed"|"expired";
    score0_100?: number|null;
    takenAt?: ISODateTime|null;
    evidenceUrl?: string|null;
  }>;
}
```

## 6.3 `gq.attempts.record`

* **AuthZ:** `gq.attempts:edit` (self or scoped)
* **Audit:** status-specific per workflow

**Input**

```ts
{
  id?: Id; // create or update
  userId: Id;
  gqOfferingId: Id;
  status: "not_started"|"in_progress"|"completed"|"expired";
  score0_100?: number|null;
  takenAt?: ISODateTime|null;
  evidenceUrl?: string|null;
  source?: string|null;
}
```

**Output**

```ts
{ attemptId: Id }
```

## 6.4 `gq.attempts.latestByOffering`

* **AuthZ:** `gq.attempts:view` (scoped) or self
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  latest: Array<{
    gqOfferingId: Id;
    attemptId: Id;
    status: "not_started"|"in_progress"|"completed"|"expired";
    score0_100?: number|null;
    takenAt?: ISODateTime|null;
  }>;
}
```

---

# 7. Router: `learning`

Purpose: content/modules/assignments/completions.

## 7.1 `learning.content.list`

* **AuthZ:** `learning.content:view` (scoped)
* **Audit:** none

**Input**

```ts
{ program?: "academy"|"client_delivery"|"internal_delivery"|"ops_resources"; status?: "draft"|"active"|"archived" }
```

**Output**

```ts
{ contents: Array<{ id: Id; title: string; program: string; status: string }> }
```

## 7.2 `learning.content.get`

* **AuthZ:** `learning.content:view`
* **Audit:** none

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{
  content: { id: Id; title: string; description?: string|null; program: string; status: string };
  modules: Array<{ id: Id; title: string; contentType: "link"|"document"|"video"; url: string; sortOrder: number; status: "active"|"archived" }>;
}
```

## 7.3 `learning.content.create`

* **AuthZ:** `learning.content:create`
* **Audit:** `learning.content.created`

**Input**

```ts
{ title: string; description?: string|null; program: "academy"|"client_delivery"|"internal_delivery"|"ops_resources" }
```

**Output**

```ts
{ contentId: Id }
```

## 7.4 `learning.module.create`

* **AuthZ:** `learning.modules:create`
* **Audit:** `learning.module.created`

**Input**

```ts
{
  learningContentId: Id;
  title: string;
  contentType: "link"|"document"|"video";
  url: string;
  estimatedMinutes?: number|null;
  sortOrder: number;
  isRequiredDefault?: boolean;
}
```

**Output**

```ts
{ moduleId: Id }
```

## 7.5 `learning.module.update`

* **AuthZ:** `learning.modules:edit`
* **Audit:** `learning.module.updated`

**Input**

```ts
{ id: Id; patch: Partial<{ title: string; url: string; sortOrder: number; status: "active"|"archived" }> }
```

**Output**

```ts
{ ok: true }
```

## 7.6 `learning.assignment.create`

* **AuthZ:** `learning.assignments:create`
* **Audit:** `learning.assignment.created`

**Input**

```ts
{
  targetType: "user"|"delivery_pod"|"cohort"|"project";
  targetId: Id;
  scopeType: "content"|"module";
  learningContentId?: Id;
  learningModuleId?: Id;
  isRequired: boolean;
  effectiveFrom: ISODate;
  effectiveTo?: ISODate|null;
  dueDate?: ISODate|null;
  assignmentSource: string;
}
```

**Output**

```ts
{ assignmentId: Id }
```

## 7.7 `learning.completions.mark`

* **AuthZ:** `learning.completions:edit` (self or scoped)
* **Audit:** `learning.completion.completed` / override actions

**Input**

```ts
{
  userId: Id;
  learningModuleId: Id;
  status: "not_started"|"in_progress"|"completed";
  override?: { flag: boolean; reason?: string|null } // required if admin reset/override
}
```

**Output**

```ts
{ ok: true }
```

## 7.8 `learning.progress.getByUser`

* **AuthZ:** `learning.completions:view` (self or scoped)
* **Audit:** none

**Input**

```ts
{ userId: Id }
```

**Output**

```ts
{
  modules: Array<{
    learningModuleId: Id;
    title: string;
    contentType: "link"|"document"|"video";
    status: "not_started"|"in_progress"|"completed";
    completedAt?: ISODateTime|null;
  }>;
}
```

---

# 8. Router: `assessment`

Purpose: 360 periods, submissions, scoring, aggregates, interventions, profile composition, exports.

## 8.1 `assessment.period.ensure`

* **AuthZ:** `assessment.periods:create` (scoped)
* **Audit:** `assessment.period.ensured` (optional)

**Input**

```ts
{ userId: Id; year: number; month: number } // month 1..12
```

**Output**

```ts
{ assessmentPeriodId: Id }
```

## 8.2 `assessment.submission.createOrGetDraft`

* **AuthZ:** `assessment.submissions:create` (scoped)
* **Audit:** `assessment.submission.created` (first time only)

**Input**

```ts
{
  assessmentPeriodId: Id;
  raterUserId?: Id; // defaults to ctx.user.id
  raterType: "team_lead"|"coach"|"peer"|"cross_functional"|"self"|"client_stakeholder";
}
```

**Output**

```ts
{ submissionId: Id; state: "draft"|"submitted" }
```

## 8.3 `assessment.submission.saveDraft`

* **AuthZ:** `assessment.submissions:edit` (owner or admin)
* **Audit:** `assessment.submission.saved_draft`

**Input**

```ts
{
  submissionId: Id;
  sections: Array<{
    section: "attendance"|"execution"|"culture"|"academy"|"impact"|"risk_support"|"development_plan"|"overall_notes";
    score0_100?: number|null;
    notes?: string|null;
    evidence?: any; // jsonb
  }>;
}
```

**Output**

```ts
{ ok: true }
```

## 8.4 `assessment.submission.submit`

* **AuthZ:** `assessment.submissions:edit` (owner or admin)
* **Audit:** `assessment.submission.submitted`

**Input**

```ts
{ submissionId: Id }
```

**Output**

```ts
{ ok: true; submittedAt: ISODateTime }
```

## 8.5 `assessment.aggregate.recalculate`

* **AuthZ:** `assessment.aggregation:admin`
* **Audit:** `assessment.aggregate.recalculated`

**Input**

```ts
{ assessmentPeriodId: Id }
```

**Output**

```ts
{ ok: true; calculatedAt: ISODateTime; jobReadyScore: number; band: "ready_now"|"near_ready"|"developing"|"not_ready" }
```

## 8.6 `assessment.intervention.upsert`

* **AuthZ:** `assessment.interventions:edit`
* **Audit:** lifecycle actions per workflow

**Input**

```ts
{
  id?: Id;
  assessmentPeriodId: Id;
  ownerUserId?: Id|null;
  interventionType: string;
  timeline?: string|null;
  successMetric?: string|null;
  status: "planned"|"in_progress"|"completed"|"cancelled";
}
```

**Output**

```ts
{ interventionId: Id }
```

## 8.7 `assessment.profile.get360`

* **AuthZ:** `assessment.reports:view` (self or scoped)
* **Audit:** none

**Input**

```ts
{ userId: Id; includeHistory?: boolean }
```

**Output**

```ts
{
  person: { userId: Id; fullName: string; roleTitle?: string|null; engagementType?: string|null };
  latestAggregate?: { assessmentPeriodId: Id; jobReadyScore: number; band: string; calculatedAt: ISODateTime }|null;
  history?: Array<{ assessmentPeriodId: Id; year: number; month: number; jobReadyScore: number; band: string; calculatedAt: ISODateTime }>;
  interventions?: Array<{ id: Id; status: string; interventionType: string; timeline?: string|null; successMetric?: string|null }>;
  gqLatest: Array<{ gqOfferingId: Id; status: string; score0_100?: number|null; takenAt?: ISODateTime|null }>;
}
```

## 8.8 `assessment.export.pdf`

* **AuthZ:** `assessment.reports:admin` or `assessment.reports:view` with explicit export permission (`analytics.exports:create`) depending on policy
* **Audit:** `export.generated`

**Input**

```ts
{ userId: Id; year?: number; month?: number } // optional for latest
```

**Output**

```ts
{ exportId: Id; fileRef: string }
```

---

# 9. Router: `invoice`

Purpose: invoice submission, queues, approvals, reporting.

## 9.1 `invoice.listMine`

* **AuthZ:** `invoice.submission:view` (self)
* **Audit:** none

**Input**

```ts
{ status?: "draft"|"submitted"|"approved"|"rejected"; cursor?: string; limit?: number }
```

**Output**

```ts
{
  items: Array<{ id: Id; status: string; periodStart: ISODate; periodEnd: ISODate; units: number; projectId: Id; organizationId: Id }>;
  nextCursor?: string;
}
```

## 9.2 `invoice.create`

* **AuthZ:** `invoice.submission:create` (self or scoped)
* **Audit:** `invoice.created`

**Input**

```ts
{
  organizationId: Id;
  projectId: Id;
  deliveryPodId?: Id|null;
  periodStart: ISODate;
  periodEnd: ISODate;
  units: number;
  unitType: string;
  notes?: string|null;
  attachmentUrls?: string[]|null;
}
```

**Output**

```ts
{ invoiceId: Id; status: "draft" }
```

## 9.3 `invoice.updateDraft`

* **AuthZ:** `invoice.submission:edit` (owner or admin)
* **Audit:** `invoice.updated`

**Input**

```ts
{ id: Id; patch: Partial<{ units: number; unitType: string; notes: string|null; attachmentUrls: string[]|null; periodStart: ISODate; periodEnd: ISODate }> }
```

**Output**

```ts
{ ok: true }
```

## 9.4 `invoice.submit`

* **AuthZ:** `invoice.submission:edit` (owner or admin)
* **Audit:** `invoice.submitted`

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{ ok: true; submittedAt: ISODateTime }
```

## 9.5 `invoice.approval.queue`

* **AuthZ:** `invoice.approval:view` (scoped)
* **Audit:** none

**Input**

```ts
{ organizationId?: Id; projectId?: Id; status?: "submitted"; cursor?: string; limit?: number }
```

**Output**

```ts
{
  items: Array<{ id: Id; submitterUserId: Id; periodStart: ISODate; periodEnd: ISODate; units: number; projectId: Id; organizationId: Id; submittedAt: ISODateTime }>;
  nextCursor?: string;
}
```

## 9.6 `invoice.approval.act`

* **AuthZ:** `invoice.approval:approve` (scoped)
* **Audit:** `invoice.approved` / `invoice.rejected`

**Input**

```ts
{ invoiceId: Id; action: "approved"|"rejected"; comment?: string|null }
```

**Output**

```ts
{ ok: true; newStatus: "approved"|"rejected"; actedAt: ISODateTime }
```

## 9.7 `invoice.export.pdf`

* **AuthZ:** `invoice.reports:create` or `analytics.exports:create` (policy-based)
* **Audit:** `export.generated`

**Input**

```ts
{ invoiceId: Id }
```

**Output**

```ts
{ exportId: Id; fileRef: string }
```

---

# 10. Router: `comms`

Purpose: announcements and notification templates.

## 10.1 `comms.announcements.list`

* **AuthZ:** `comms.announcements:view` (scoped)
* **Audit:** none

**Input**

```ts
{ status?: "draft"|"published"|"archived"; cursor?: string; limit?: number }
```

**Output**

```ts
{
  items: Array<{ id: Id; title: string; priority: string; status: string; publishedAt?: ISODateTime|null; expiresAt?: ISODateTime|null }>;
  nextCursor?: string;
}
```

## 10.2 `comms.announcements.create`

* **AuthZ:** `comms.announcements:create`
* **Audit:** `announcement.created`

**Input**

```ts
{
  title: string;
  body: string;
  priority?: "normal"|"high"|"critical";
  targets: Array<{ targetType: "organization"|"domain"|"project"|"delivery_pod"|"cohort"; targetId: Id }>;
  expiresAt?: ISODateTime|null;
}
```

**Output**

```ts
{ announcementId: Id }
```

## 10.3 `comms.announcements.publish`

* **AuthZ:** `comms.announcements:edit`
* **Audit:** `announcement.published`

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{ ok: true; publishedAt: ISODateTime }
```

## 10.4 `comms.announcements.archive`

* **AuthZ:** `comms.announcements:admin`
* **Audit:** `announcement.archived`

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{ ok: true }
```

## 10.5 `comms.templates.list`

* **AuthZ:** `comms.notifications:view` (admin)
* **Audit:** none

**Input**

```ts
{}
```

**Output**

```ts
{ templates: Array<{ id: Id; eventType: string; isEnabled: boolean }> }
```

## 10.6 `comms.templates.upsert`

* **AuthZ:** `comms.notifications:admin`
* **Audit:** `notification_template.updated`

**Input**

```ts
{ id?: Id; eventType: string; subjectTemplate: string; bodyTemplate: string; isEnabled: boolean }
```

**Output**

```ts
{ templateId: Id }
```

---

# 11. Router: `analytics`

Purpose: dashboard views, exports registry.

## 11.1 `analytics.views.listMine`

* **AuthZ:** `analytics.dashboard_views:view` (self)
* **Audit:** none

**Input**

```ts
{ viewType?: string }
```

**Output**

```ts
{ views: Array<{ id: Id; name: string; viewType: string; filters: any }> }
```

## 11.2 `analytics.views.save`

* **AuthZ:** `analytics.dashboard_views:edit` (self)
* **Audit:** `dashboard_view.created` / `dashboard_view.updated`

**Input**

```ts
{ id?: Id; name: string; viewType: string; filters: any }
```

**Output**

```ts
{ viewId: Id }
```

## 11.3 `analytics.exports.listMine`

* **AuthZ:** `analytics.exports:view` (self)
* **Audit:** none

**Input**

```ts
{ cursor?: string; limit?: number }
```

**Output**

```ts
{
  items: Array<{ id: Id; exportType: string; generatedAt: ISODateTime; fileRef?: string|null }>;
  nextCursor?: string;
}
```

---

# 12. Router: `notifications`

Purpose: user notifications feed.

## 12.1 `notifications.listMine`

* **AuthZ:** authenticated only
* **Audit:** none

**Input**

```ts
{ unreadOnly?: boolean; cursor?: string; limit?: number }
```

**Output**

```ts
{
  items: Array<{ id: Id; message: string; isRead: boolean; createdAt: ISODateTime; entityType?: string|null; entityId?: Id|null }>;
  nextCursor?: string;
}
```

## 12.2 `notifications.markRead`

* **AuthZ:** self
* **Audit:** optional (`notification.read`)

**Input**

```ts
{ id: Id }
```

**Output**

```ts
{ ok: true }
```

---

# 13. Non-Functional API Requirements (Normative)

## 13.1 Validation

* All inputs must be validated using zod schemas.
* Invalid inputs return structured tRPC errors.

## 13.2 Authorization

* Every procedure must call the centralized authorize service.
* The procedure must declare the functional area + level.

## 13.3 Audit

* Mutations must write audit logs using canonical action keys.

## 13.4 Consistent Error Types

* `UNAUTHORIZED` when unauthenticated
* `FORBIDDEN` when lacking permission
* `BAD_REQUEST` for validation errors
* `CONFLICT` for UQ and invalid transitions

---

# 14. Open Items (For Finalization)

1. Default self-service policy:

   * Which People fields can a user edit under self scope?
2. Export policy:

   * Is `analytics.exports:create` required for any PDF generation?
3. Draft reopening:

   * Is `assessment.submission.reopened` allowed?
4. Notification auditing:

   * Should `notification.read` be audited?

---

```
