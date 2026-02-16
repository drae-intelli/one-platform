import type { InterviewStatus } from "./enums";

/**
 * Valid interview status transitions per Workflow Spec section 7.
 *
 * Transition table:
 *   scheduled       -> completed, cancelled, on_hold
 *   completed       -> feedback_pending, on_hold
 *   feedback_pending -> recommended, not_recommended, on_hold
 *   recommended     -> (terminal)
 *   not_recommended -> (terminal)
 *   on_hold         -> (terminal)
 *   cancelled       -> (terminal)
 */
export const VALID_INTERVIEW_TRANSITIONS: Record<
  InterviewStatus,
  readonly InterviewStatus[]
> = {
  scheduled: ["completed", "cancelled", "on_hold"],
  completed: ["feedback_pending", "on_hold"],
  feedback_pending: ["recommended", "not_recommended", "on_hold"],
  recommended: [],
  not_recommended: [],
  on_hold: [],
  cancelled: [],
};

/** Returns true if transitioning from `current` to `next` is allowed. */
export const isValidInterviewTransition = (
  current: InterviewStatus,
  next: InterviewStatus
): boolean =>
  (VALID_INTERVIEW_TRANSITIONS[current] as readonly string[]).includes(next);
