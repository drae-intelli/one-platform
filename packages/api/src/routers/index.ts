import { protectedProcedure, publicProcedure, router } from "../index";
import { analyticsRouter } from "./analytics";
import { assessmentRouter } from "./assessment";
import { commsRouter } from "./comms";
import { gqRouter } from "./gq";
import { invoiceRouter } from "./invoice";
import { learningRouter } from "./learning";
import { membershipRouter } from "./membership";
import { notificationsRouter } from "./notifications";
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
  comms: commsRouter,
  notifications: notificationsRouter,
  analytics: analyticsRouter,
});
export type AppRouter = typeof appRouter;
