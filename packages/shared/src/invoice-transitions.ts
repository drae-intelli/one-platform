import type { InvoiceStatus } from "./enums";

/**
 * Valid invoice status transitions per Workflow Spec section 5.2.
 *
 * Transition table:
 *   draft     -> submitted
 *   submitted -> approved, rejected
 *   approved  -> (terminal)
 *   rejected  -> draft (revise)
 */
export const VALID_INVOICE_TRANSITIONS: Record<
  InvoiceStatus,
  readonly InvoiceStatus[]
> = {
  draft: ["submitted"],
  submitted: ["approved", "rejected"],
  approved: [],
  rejected: ["draft"],
};

/** Returns true if transitioning invoice from `current` to `next` is allowed. */
export const isValidInvoiceTransition = (
  current: InvoiceStatus,
  next: InvoiceStatus
): boolean =>
  (VALID_INVOICE_TRANSITIONS[current] as readonly string[]).includes(next);
