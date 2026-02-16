import type { LearningCompletionStatus, LearningContentStatus } from "./enums";

/**
 * Valid learning content status transitions per Workflow Spec section 4.2.
 *
 * Transition table:
 *   draft    -> active, archived
 *   active   -> archived
 *   archived -> (terminal)
 */
export const VALID_CONTENT_TRANSITIONS: Record<
  LearningContentStatus,
  readonly LearningContentStatus[]
> = {
  draft: ["active", "archived"],
  active: ["archived"],
  archived: [],
};

/** Returns true if transitioning content from `current` to `next` is allowed. */
export const isValidContentTransition = (
  current: LearningContentStatus,
  next: LearningContentStatus
): boolean =>
  (VALID_CONTENT_TRANSITIONS[current] as readonly string[]).includes(next);

/**
 * Valid learning completion status transitions per Workflow Spec section 4.5.
 *
 * Transition table:
 *   not_started -> in_progress
 *   in_progress -> completed
 *   completed   -> not_started (admin reset only, enforced at endpoint level)
 */
export const VALID_COMPLETION_TRANSITIONS: Record<
  LearningCompletionStatus,
  readonly LearningCompletionStatus[]
> = {
  not_started: ["in_progress"],
  in_progress: ["completed"],
  completed: ["not_started"],
};

/** Returns true if transitioning completion from `current` to `next` is allowed. */
export const isValidCompletionTransition = (
  current: LearningCompletionStatus,
  next: LearningCompletionStatus
): boolean =>
  (VALID_COMPLETION_TRANSITIONS[current] as readonly string[]).includes(next);
