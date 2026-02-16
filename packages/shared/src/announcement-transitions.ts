import type { AnnouncementStatus } from "./enums";

/**
 * Valid announcement status transitions per Workflow Spec section 6.1.
 *
 * Transition table:
 *   draft     -> published, archived
 *   published -> archived
 *   archived  -> (terminal)
 */
export const VALID_ANNOUNCEMENT_TRANSITIONS: Record<
  AnnouncementStatus,
  readonly AnnouncementStatus[]
> = {
  draft: ["published", "archived"],
  published: ["archived"],
  archived: [],
};

/** Returns true if transitioning announcement from `current` to `next` is allowed. */
export const isValidAnnouncementTransition = (
  current: AnnouncementStatus,
  next: AnnouncementStatus
): boolean =>
  (VALID_ANNOUNCEMENT_TRANSITIONS[current] as readonly string[]).includes(next);
