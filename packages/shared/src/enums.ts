/** Canonical enum definitions for the Intellibus Platform.
 *  Source of truth: Data Dictionary Section 10. */

export const userStatus = ["active", "inactive", "archived"] as const;
export type UserStatus = (typeof userStatus)[number];

export const organizationType = ["internal", "client", "partner"] as const;
export type OrganizationType = (typeof organizationType)[number];

export const organizationStatus = ["active", "archived"] as const;
export type OrganizationStatus = (typeof organizationStatus)[number];

export const domainStatus = ["active", "archived"] as const;
export type DomainStatus = (typeof domainStatus)[number];

export const permissionLevel = [
  "none",
  "view",
  "create",
  "edit",
  "approve",
  "admin",
] as const;
export type PermissionLevel = (typeof permissionLevel)[number];

export const scopeType = [
  "self",
  "organization",
  "domain",
  "project",
  "delivery_pod",
  "cohort",
] as const;
export type ScopeType = (typeof scopeType)[number];

export const projectStatus = [
  "planned",
  "active",
  "paused",
  "completed",
  "archived",
] as const;
export type ProjectStatus = (typeof projectStatus)[number];

export const deliveryPodStatus = ["active", "inactive", "archived"] as const;
export type DeliveryPodStatus = (typeof deliveryPodStatus)[number];

export const memberRole = ["member", "lead"] as const;
export type MemberRole = (typeof memberRole)[number];

export const cohortStatus = ["active", "archived"] as const;
export type CohortStatus = (typeof cohortStatus)[number];

export const complianceStatus = [
  "not_required",
  "required",
  "in_progress",
  "complete",
  "expired",
  "rejected",
] as const;
export type ComplianceStatus = (typeof complianceStatus)[number];

export const interviewStatus = [
  "scheduled",
  "completed",
  "feedback_pending",
  "recommended",
  "not_recommended",
  "on_hold",
  "cancelled",
] as const;
export type InterviewStatus = (typeof interviewStatus)[number];

export const gqAttemptStatus = [
  "not_started",
  "in_progress",
  "completed",
  "expired",
] as const;
export type GqAttemptStatus = (typeof gqAttemptStatus)[number];

export const learningContentProgram = [
  "academy",
  "client_delivery",
  "internal_delivery",
  "ops_resources",
] as const;
export type LearningContentProgram = (typeof learningContentProgram)[number];

export const learningContentStatus = ["draft", "active", "archived"] as const;
export type LearningContentStatus = (typeof learningContentStatus)[number];

export const learningModuleContentType = ["link", "document", "video"] as const;
export type LearningModuleContentType =
  (typeof learningModuleContentType)[number];

export const learningModuleStatus = ["active", "archived"] as const;
export type LearningModuleStatus = (typeof learningModuleStatus)[number];

export const learningCompletionStatus = [
  "not_started",
  "in_progress",
  "completed",
] as const;
export type LearningCompletionStatus =
  (typeof learningCompletionStatus)[number];

export const learningAssignmentTargetType = [
  "user",
  "delivery_pod",
  "cohort",
  "project",
] as const;
export type LearningAssignmentTargetType =
  (typeof learningAssignmentTargetType)[number];

export const learningAssignmentScopeType = ["content", "module"] as const;
export type LearningAssignmentScopeType =
  (typeof learningAssignmentScopeType)[number];

export const assessmentSubmissionState = ["draft", "submitted"] as const;
export type AssessmentSubmissionState =
  (typeof assessmentSubmissionState)[number];

export const assessmentRaterType = [
  "team_lead",
  "coach",
  "peer",
  "cross_functional",
  "self",
  "client_stakeholder",
] as const;
export type AssessmentRaterType = (typeof assessmentRaterType)[number];

export const assessmentSection = [
  "attendance",
  "execution",
  "culture",
  "academy",
  "impact",
  "risk_support",
  "development_plan",
  "overall_notes",
] as const;
export type AssessmentSection = (typeof assessmentSection)[number];

export const jobReadyBand = [
  "ready_now",
  "near_ready",
  "developing",
  "not_ready",
] as const;
export type JobReadyBand = (typeof jobReadyBand)[number];

export const interventionStatus = [
  "planned",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type InterventionStatus = (typeof interventionStatus)[number];

export const invoiceStatus = [
  "draft",
  "submitted",
  "approved",
  "rejected",
] as const;
export type InvoiceStatus = (typeof invoiceStatus)[number];

export const invoiceApprovalAction = ["approved", "rejected"] as const;
export type InvoiceApprovalAction = (typeof invoiceApprovalAction)[number];

export const announcementPriority = ["normal", "high", "critical"] as const;
export type AnnouncementPriority = (typeof announcementPriority)[number];

export const announcementStatus = ["draft", "published", "archived"] as const;
export type AnnouncementStatus = (typeof announcementStatus)[number];

export const announcementTargetType = [
  "organization",
  "domain",
  "project",
  "delivery_pod",
  "cohort",
] as const;
export type AnnouncementTargetType = (typeof announcementTargetType)[number];

export const relationshipType = [
  "team_lead",
  "coach",
  "invoice_approver",
  "manager",
] as const;
export type RelationshipType = (typeof relationshipType)[number];
