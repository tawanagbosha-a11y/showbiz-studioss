import type { Instrumentation } from "next";

/** Server errors (pages, API routes, Server Actions) → log line + throttled email alert to the studio. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { db } = await import("@/lib/db");
    const { reportError } = await import("@/lib/monitoring/report");
    const e = err instanceof Error ? err : new Error(String(err));
    const digest = typeof err === "object" && err && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
    // Never include query strings: they can carry tokens (quote links, sign-in links)
    const path = request.path.split("?")[0];
    await reportError(db, { kind: "request", message: e.message || "Unknown error", where: `${request.method} ${context.routePath || path} (${context.routeType})`, digest, stack: e.stack });
  } catch (inner) {
    console.error("[monitor] could not report error", inner);
  }
};
