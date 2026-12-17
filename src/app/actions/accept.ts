"use server";

import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { sendWelcome } from "@/lib/clients/welcome";
import { acceptQuote } from "@/lib/quotes/accept";

export type AcceptState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "accepted"; clientId: string; emailed: boolean; newClient: boolean };

export async function acceptQuoteAction(_prev: AcceptState, form: FormData): Promise<AcceptState> {
  const token = String(form.get("token") ?? "");
  if (form.get("agree") !== "on") return { status: "error", message: "Please tick the box to confirm you accept the quote and terms." };

  const res = await acceptQuote(db, token);
  if (!res.ok) {
    return {
      status: "error",
      message: res.reason === "expired" ? "This quote has expired. Request a new one and we'll re-quote." : "We couldn't find this quote.",
    };
  }
  // New client → welcome email with their ID and portal setup link (sent once, ever)
  const mail = res.newClient ? await sendWelcome(res.clientDbId) : null;
  kickJobs(); // project + deposit invoice within seconds
  return {
    status: "accepted",
    clientId: res.clientId,
    newClient: res.newClient,
    emailed: mail ? mail.status === "SENT" || mail.status === "LOGGED" || mail.status === "SKIPPED" : false,
  };
}
