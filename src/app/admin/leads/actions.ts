"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/admin/guard";
import { convertEnquiryToClient } from "@/lib/clients/onboard";
import { sendWelcome } from "@/lib/clients/welcome";
import type { AdminResult } from "../rates/actions";

/** Admin approves a lead → client with SBZ ID (or linked to the existing client) + welcome email. */
export async function approveLead(_: AdminResult, f: FormData): Promise<AdminResult> {
  try {
    await assertAdmin();
    const id = z.string().min(1).parse(f.get("enquiryId"));
    const res = await convertEnquiryToClient(db, id);
    let note = "";
    if (res.created) {
      const mail = await sendWelcome(res.client.id);
      note = mail.status === "FAILED" ? " Welcome email FAILED: check email settings." : " Welcome email sent.";
    } else if (res.matchedBy) {
      note = ` Matched existing client by ${res.matchedBy}.`;
    }
    refresh();
    return { ok: true, message: `${res.created ? "Created" : "Linked to"} ${res.client.clientId}.${note}` };
  } catch (e) {
    if ((e as Error).message === "Not authorised") return { ok: false, message: "Not authorised." };
    console.error(e);
    return { ok: false, message: "Couldn't approve this lead." };
  }
}

export async function resendWelcome(_: AdminResult, f: FormData): Promise<AdminResult> {
  try {
    await assertAdmin();
    const id = z.string().min(1).parse(f.get("clientId"));
    // Clear a FAILED attempt so it can be retried (SENT ones stay blocked: never double-send)
    await db.emailOutbox.deleteMany({ where: { idempotencyKey: `welcome:${id}`, status: "FAILED" } });
    const r = await sendWelcome(id);
    refresh();
    return { ok: r.status !== "FAILED", message: r.status === "SKIPPED" ? "Already sent earlier." : r.status === "FAILED" ? `Failed: ${r.error}` : "Welcome email sent." };
  } catch {
    return { ok: false, message: "Couldn't send." };
  }
}
