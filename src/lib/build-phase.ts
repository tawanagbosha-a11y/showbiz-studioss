/**
 * Hosts like Railway build the site without database access. During `next build`, cached reads
 * fall back to safe defaults instead of failing the build; scripts/start.sh then refreshes every
 * cached page the moment the server starts with its database (POST /api/revalidate).
 * At runtime, database errors are never hidden.
 */
export const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

export async function orBuildDefault<T>(read: () => Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    return await read();
  } catch (e) {
    if (!isBuildPhase()) throw e;
    console.warn(`[build] no database for ${what}: using defaults until the server starts`);
    return fallback;
  }
}
