import { logger } from "@one-platform/shared";
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Context } from "./context";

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
