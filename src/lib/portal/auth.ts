import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";

/** For portal pages and actions: the signed-in client, or off to the login page. */
export async function requireClient() {
  const user = await getSessionUser();
  if (!user || user.role !== "CLIENT" || !user.client || user.client.deletedAt) redirect("/portal/login");
  return { user, client: user.client, who: { clientId: user.client.id, userId: user.id } };
}
