import {
  announcementPriority,
  announcementStatus,
  announcementTargetType,
  assessmentRaterType,
  assessmentSection,
  assessmentSubmissionState,
  cohortStatus,
  complianceStatus,
  deliveryPodStatus,
  gqAttemptStatus,
  interventionStatus,
  interviewStatus,
  invoiceApprovalAction,
  invoiceStatus,
  jobReadyBand,
  learningAssignmentScopeType,
  learningAssignmentTargetType,
  learningCompletionStatus,
  learningContentProgram,
  learningContentStatus,
  learningModuleContentType,
  learningModuleStatus,
  memberRole,
  organizationStatus,
  organizationType,
  permissionLevel,
  projectStatus,
  scopeType,
  userStatus,
} from "@one-platform/shared";
import { pgEnum } from "drizzle-orm/pg-core";

export const userStatusEnum = pgEnum("user_status", userStatus);
export const organizationTypeEnum = pgEnum(
  "organization_type",
  organizationType
);
export const organizationStatusEnum = pgEnum(
  "organization_status",
  organizationStatus
);
export const domainStatusEnum = pgEnum("domain_status", organizationStatus);
export const permissionLevelEnum = pgEnum("permission_level", permissionLevel);
export const scopeTypeEnum = pgEnum("scope_type", scopeType);
export const projectStatusEnum = pgEnum("project_status", projectStatus);
export const deliveryPodStatusEnum = pgEnum(
  "delivery_pod_status",
  deliveryPodStatus
);
export const memberRoleEnum = pgEnum("member_role", memberRole);
export const cohortStatusEnum = pgEnum("cohort_status", cohortStatus);
export const complianceStatusEnum = pgEnum(
  "compliance_status",
  complianceStatus
);
export const interviewStatusEnum = pgEnum("interview_status", interviewStatus);
export const gqAttemptStatusEnum = pgEnum("gq_attempt_status", gqAttemptStatus);
export const learningContentProgramEnum = pgEnum(
  "learning_content_program",
  learningContentProgram
);
export const learningContentStatusEnum = pgEnum(
  "learning_content_status",
  learningContentStatus
);
export const learningModuleContentTypeEnum = pgEnum(
  "learning_module_content_type",
  learningModuleContentType
);
export const learningModuleStatusEnum = pgEnum(
  "learning_module_status",
  learningModuleStatus
);
export const learningCompletionStatusEnum = pgEnum(
  "learning_completion_status",
  learningCompletionStatus
);
export const learningAssignmentTargetTypeEnum = pgEnum(
  "learning_assignment_target_type",
  learningAssignmentTargetType
);
export const learningAssignmentScopeTypeEnum = pgEnum(
  "learning_assignment_scope_type",
  learningAssignmentScopeType
);
export const assessmentSubmissionStateEnum = pgEnum(
  "assessment_submission_state",
  assessmentSubmissionState
);
export const assessmentRaterTypeEnum = pgEnum(
  "assessment_rater_type",
  assessmentRaterType
);
export const assessmentSectionEnum = pgEnum(
  "assessment_section",
  assessmentSection
);
export const jobReadyBandEnum = pgEnum("job_ready_band", jobReadyBand);
export const interventionStatusEnum = pgEnum(
  "intervention_status",
  interventionStatus
);
export const invoiceStatusEnum = pgEnum("invoice_status", invoiceStatus);
export const invoiceApprovalActionEnum = pgEnum(
  "invoice_approval_action",
  invoiceApprovalAction
);
export const announcementPriorityEnum = pgEnum(
  "announcement_priority",
  announcementPriority
);
export const announcementStatusEnum = pgEnum(
  "announcement_status",
  announcementStatus
);
export const announcementTargetTypeEnum = pgEnum(
  "announcement_target_type",
  announcementTargetType
);
