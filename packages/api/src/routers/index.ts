import { protectedProcedure, publicProcedure, router } from "../index";
import { assessmentRouter } from "./assessment";
import { gqRouter } from "./gq";
import { invoiceRouter } from "./invoice";
import { learningRouter } from "./learning";
import { membershipRouter } from "./membership";
import { peopleRouter } from "./people";
import { structureRouter } from "./structure";

export const appRouter = router({
  healthCheck: publicProcedure.query(() => {
    return "OK";
  }),
  privateData: protectedProcedure.query(({ ctx }) => {
    return {
      message: "This is private",
      user: ctx.session.user,
    };
  }),
  structure: structureRouter,
  membership: membershipRouter,
  people: peopleRouter,
  gq: gqRouter,
  learning: learningRouter,
  assessment: assessmentRouter,
  invoice: invoiceRouter,
});
export type AppRouter = typeof appRouter;
