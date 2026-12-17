"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { convertEnquiryToClient } from "@/lib/clients/onboard";
import { sendWelcome } from "@/lib/clients/welcome";

/** Admin approves a lead → client with SBZ ID (or linked to the existing client) + welcome email. */
export async function approveLead(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("lead.approved", "enquiry", async () => {
    const id = z.string().min(1).parse(f.get("enquiryId"));
    const res = await convertEnquiryToClient(db, id);
    let note = "";
    if (res.created) {
      const mail = await sendWelcome(res.client.id);
      note = mail.status === "FAILED" ? " Welcome email FAILED: check email settings." : " Welcome email sent.";
    } else if (res.matchedBy) {
      note = ` Matched existing client by ${res.matchedBy}.`;
    }
    return { id, message: `${res.created ? "Created" : "Linked to"} ${res.client.clientId}.${note}`, meta: { clientId: res.client.clientId } };
  });
}

export async function resendWelcome(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("client.welcome_resent", "client", async () => {
    const id = z.string().min(1).parse(f.get("clientId"));
    // Clear a FAILED attempt so it can be retried (SENT ones stay blocked: never double-send)
    await db.emailOutbox.deleteMany({ where: { idempotencyKey: `welcome:${id}`, status: "FAILED" } });
    const r = await sendWelcome(id);
    if (r.status === "FAILED") throw new AdminError(`Failed: ${r.error}`);
    return { id, message: r.status === "SKIPPED" ? "Already sent earlier." : "Welcome email sent." };
  });
}
