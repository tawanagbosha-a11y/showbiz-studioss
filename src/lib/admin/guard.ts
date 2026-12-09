import "server-only";
import { headers } from "next/headers";
import { isAdminAuthorization } from "./basic-auth";

/** Second check inside every admin Server Action (never rely on the proxy alone). */
export async function assertAdmin(): Promise<void> {
  const h = await headers();
  if (!isAdminAuthorization(h.get("authorization"))) throw new Error("Not authorised");
}
