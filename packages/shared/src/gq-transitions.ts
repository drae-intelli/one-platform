import type { GqAttemptStatus } from "./enums";

/**
 * Valid GQ attempt status transitions per Workflow Spec section 3.3.
 *
 * Transition table:
 *   not_started -> in_progress, expired
 *   in_progress -> completed
 *   completed   -> expired
 *   expired     -> (terminal)
 */
export const VALID_GQ_ATTEMPT_TRANSITIONS: Record<
  GqAttemptStatus,
  readonly GqAttemptStatus[]
> = {
  not_started: ["in_progress", "expired"],
  in_progress: ["completed"],
  completed: ["expired"],
  expired: [],
};

/** Returns true if transitioning from `current` to `next` is allowed. */
export const isValidGqAttemptTransition = (
  current: GqAttemptStatus,
  next: GqAttemptStatus
): boolean =>
  (VALID_GQ_ATTEMPT_TRANSITIONS[current] as readonly string[]).includes(next);
