# Intellibus Platform  
## System Architecture Overview  
Version: v1.0 (Backend Groundwork)

---

# 1. Purpose

This document defines the high-level architecture of the Intellibus Platform backend.  
It establishes structural boundaries, module responsibilities, governance principles, and technical stack decisions.

This document is intended to guide implementation agents and engineers in building the backend in a controlled, scalable, and consistent manner.

---

# 2. Architectural Principles

The system is built on the following core principles:

1. **Function-Based Authorization**
   - Access control is capability-driven, not role-driven.
   - Permissions are defined by functional area + level + scope.

2. **Modular Domain Separation**
   - Each business domain (360, GQ, Learning, Invoicing, etc.) is isolated at the service layer.
   - Modules communicate through shared services (auth, audit, DB).

3. **Time-Aware Data Modeling**
   - Memberships, reporting relationships, and assessments are time-bound.
   - Historical state must be preservable.

4. **Auditability**
   - All critical mutations must produce an audit log entry.
   - Financial and evaluative changes must be traceable.

5. **Separation of Objective and Evaluative Systems**
   - GQ (objective test-based skill validation) is independent from 360 (recurring evaluator-driven performance review).
   - The 360 Profile view composes both systems at the presentation layer.

6. **Scalability Without Structural Redesign**
   - Domains and organizations are extensible.
   - New GQ offerings and learning content require no schema redesign.

---

# 3. Technology Stack

## Backend Framework
- **Better-T-Stack**
  - tRPC API layer
  - Bun runtime
  - Next.js frontend (separate concern)

## Authentication
- **better-auth**
  - Session-based authentication
  - Middleware attaches authenticated user to request context

## Database
- **PostgreSQL (Supabase)**
  - Primary relational datastore
  - Referential integrity enforced via foreign keys
  - Indexed for performance
  - Enum types defined centrally

## ORM
- **Drizzle ORM**
  - Type-safe schema definitions
  - Migration-driven database evolution

## File Storage
- Supabase Storage (or equivalent)
  - Resumes
  - Slideware
  - Evidence documents
  - Generated PDF exports

## Deployment
- Backend hosted via Vercel (Node-compatible runtime)
- Database managed in Supabase

---

# 4. Logical Architecture Layers


Client Layer (Next.js UI)
│
▼
API Layer (tRPC)
│
▼
Domain Modules
│
▼
Database (Postgres)
│
▼
Storage + External Integrations

---

# 5. Layer Responsibilities

---

## 5.1 Client Layer

**Responsibilities:**
- Render dashboards and forms
- Display composed views (e.g., 360 Profile)
- Initiate mutations via API
- Handle UI-level validation only

**Non-Responsibilities:**
- Business logic enforcement
- Permission evaluation
- Status transition enforcement

---

## 5.2 API Layer (tRPC)

**Responsibilities:**
- Authentication enforcement
- Authorization evaluation
- Input validation (Zod)
- Business rule execution
- Audit logging for mutations
- Response shaping for UI

Every mutation must follow this pattern:

1. Authenticate
2. Authorize
3. Validate input
4. Execute database operation
5. Write audit log (if applicable)
6. Return structured response

---

## 5.3 Domain Modules

The platform is divided into distinct modules:

---

### A. Identity & Governance
Tables:
- `user`
- `permission_assignment`
- `reporting_relationship`
- `audit_log`

Responsibilities:
- Identity management
- Permission enforcement
- Reporting hierarchies
- Immutable audit records

---

### B. Organizational Structure
Tables:
- `organization`
- `domain`
- `project`
- `delivery_pod`
- `delivery_pod_membership`
- `cohort`
- `cohort_membership`

Responsibilities:
- Structural representation of work
- Time-aware team assembly
- Context resolution for evaluations and invoicing

---

### C. People & Compliance
Tables:
- `person_profile`
- `person_emergency_contact`
- `person_health_disclosure`
- `person_compliance_record`
- `person_interview`

Responsibilities:
- Operational profile data
- Compliance tracking
- Interview pipeline tracking
- Sensitive data isolation

---

### D. GQ Testing (Objective Skill)
Tables:
- `gq_offering`
- `gq_attempt`

Responsibilities:
- Define skill assessments
- Record test attempts
- Maintain objective capability history

---

### E. Learning Hub
Tables:
- `learning_content`
- `learning_module`
- `learning_assignment`
- `learning_completion`

Responsibilities:
- Structured learning content
- Multi-module programs
- Targeted assignment
- Completion tracking

---

### F. 360 Assessments (Recurring Evaluation)
Tables:
- `assessment_period`
- `assessment_submission`
- `assessment_section_score`
- `assessment_aggregate`
- `intervention_plan`

Responsibilities:
- Monthly evaluation cycles
- Multi-rater submissions
- Weighted aggregation
- Development planning

Constraints:
- One assessment period per user per month
- One submission per rater per period

---

### G. Invoicing
Tables:
- `invoice`
- `invoice_approval`

Responsibilities:
- Work submission lifecycle
- Approval workflow
- Financial audit trace

---

### H. Communications
Tables:
- `announcement`
- `announcement_target`
- `notification`
- `notification_template`

Responsibilities:
- Targeted announcements
- Event-driven notifications
- In-app + email delivery tracking

---

### I. Analytics & Reporting
Tables:
- `dashboard_view`
- `report_export`

Responsibilities:
- Saved analytical configurations
- PDF exports
- Governance tracking of data exports

---

# 6. Authorization Model

Permissions are evaluated using:

- `functional_area`
- `level`
- `scope_type`
- `scope_id`

Scope Types:
- organization
- domain
- project
- delivery_pod
- cohort
- self

Authorization is evaluated at request time using a centralized authorization service.

---

# 7. Cross-Cutting Concerns

## Audit Logging
Required for:
- Invoice status changes
- Assessment submissions
- Permission changes
- Compliance updates
- Export generation

## Status Transitions
Entities with status fields must enforce:
- Valid transitions
- Role-based transition control

## Data Integrity
- Foreign keys required
- Unique constraints for critical invariants
- Time-overlap prevention where applicable

---

# 8. Composition Rule: 360 Profile

The 360 Profile is a composed read model that includes:

- Latest 360 aggregate
- Submission history (permission-scoped)
- Intervention plans
- Latest GQ attempts per offering
- Core profile metadata

No dedicated table exists for the 360 profile; it is constructed dynamically.

---

# 9. Non-Goals (Current Phase)

- External payroll integration
- Advanced BI tooling
- Real-time analytics pipelines
- Full recruitment CRM
- Automated GQ scoring engine

---

# 10. Architectural Summary

The Intellibus Platform backend is:

- Modular
- Permission-driven
- Time-aware
- Audit-compliant
- Extensible without schema redesign
- Designed for staged implementation

This document serves as the foundational architecture reference for backend implementation.
