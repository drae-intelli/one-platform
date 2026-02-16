import type { PermissionLevel } from "@one-platform/shared";
import { logger } from "@one-platform/shared";
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Context } from "./context";
import type { ScopeContext } from "./services/authorize";
import { authorize } from "./services/authorize";

export const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof z.ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const router = t.router;

/** Middleware that logs each tRPC call with timing, requestId, and userId. */
const loggingMiddleware = t.middleware(async ({ ctx, path, type, next }) => {
  const start = performance.now();
  const result = await next({ ctx });
  const durationMs = Math.round(performance.now() - start);

  const logCtx = {
    requestId: ctx.requestId,
    userId: ctx.session?.user?.id,
    path,
    type,
    durationMs,
  };

  if (result.ok) {
    logger.info(`${type} ${path} OK (${durationMs}ms)`, logCtx);
  } else {
    logger.error(`${type} ${path} FAILED (${durationMs}ms)`, {
      ...logCtx,
      errorCode: result.error.code,
    });
  }

  return result;
});

export const publicProcedure = t.procedure.use(loggingMiddleware);

export const protectedProcedure = t.procedure
  .use(loggingMiddleware)
  .use(({ ctx, next }) => {
    if (!ctx.session) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Authentication required",
        cause: "No session",
      });
    }
    return next({
      ctx: {
        ...ctx,
        session: ctx.session,
      },
    });
  });

/**
 * Creates a tRPC middleware that enforces authorization for a procedure.
 *
 * Usage:
 * ```
 * router({
 *   myEndpoint: protectedProcedure
 *     .input(z.object({ orgId: z.string() }))
 *     .use(withAuthorization({
 *       functionalArea: "people.profile",
 *       requiredLevel: "view",
 *       resolveContext: ({ input }) => ({ organizationId: input.orgId }),
 *     }))
 *     .query(({ ctx }) => { ... })
 * })
 * ```
 */
export function withAuthorization<TInput>(opts: {
  functionalArea: string;
  requiredLevel: PermissionLevel;
  resolveContext: (params: {
    ctx: Context & { session: NonNullable<Context["session"]> };
    input: TInput;
  }) => ScopeContext | Promise<ScopeContext>;
}) {
  return t.middleware(async ({ ctx, input, next }) => {
    const session = ctx.session;
    if (!session) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }

    const targetContext = await opts.resolveContext({
      ctx: ctx as Context & { session: NonNullable<Context["session"]> },
      input: input as TInput,
    });

    const result = await authorize({
      userId: session.user.id,
      functionalArea: opts.functionalArea,
      requiredLevel: opts.requiredLevel,
      targetContext,
    });

    if (!result.authorized) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: `Insufficient permissions for ${opts.functionalArea}:${opts.requiredLevel}`,
      });
    }

    return next({
      ctx: {
        ...ctx,
        session,
        authorizedPermission: result.matchedPermission,
      },
    });
  });
}

export type { AuditEntry } from "./services/audit";
export { writeAuditLog } from "./services/audit";
export type {
  AuthorizeParams,
  AuthorizeResult,
  ScopeContext,
} from "./services/authorize";
export { authorize } from "./services/authorize";
