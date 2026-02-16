import { auth } from "@one-platform/auth";
import type { NextRequest } from "next/server";

export async function createContext(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const session = await auth.api.getSession({
    headers: req.headers,
  });
  return {
    session,
    requestId,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
