import type { InterventionStatus } from "./enums";

/**
 * Valid intervention plan status transitions per Workflow Spec section 2.6.
 *
 * Transition table:
 *   planned     -> in_progress, cancelled
 *   in_progress -> completed, cancelled
 *   completed   -> (terminal)
 *   cancelled   -> (terminal)
 */
export const VALID_INTERVENTION_TRANSITIONS: Record<
  InterventionStatus,
  readonly InterventionStatus[]
> = {
  planned: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** Returns true if transitioning intervention from `current` to `next` is allowed. */
export const isValidInterventionTransition = (
  current: InterventionStatus,
  next: InterventionStatus
): boolean =>
  (VALID_INTERVENTION_TRANSITIONS[current] as readonly string[]).includes(next);
