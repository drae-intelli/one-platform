import { z } from "zod";

/** Standard pagination input schema. Default limit=25, max=100. */
export const paginationInput = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(25),
});

export type PaginationInput = z.infer<typeof paginationInput>;

/** Standard paginated output shape. Wrap your items with this. */
export function paginatedOutput<T>(items: T[], nextCursor?: string) {
  return { items, nextCursor };
}

export type PaginatedOutput<T> = {
  items: T[];
  nextCursor?: string;
};
