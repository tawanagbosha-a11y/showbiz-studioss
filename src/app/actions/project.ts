"use server";

import { refresh } from "next/cache";
import { siteUrl } from "@/config/seo";
import { loadBusiness } from "@/lib/settings/business";
import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { studioNoticeEmail } from "@/lib/email/templates";
import { requireClient } from "@/lib/portal/auth";
import { addReferenceFiles, decideOnProof, postMessage, requestNewProject, saveBrief, submitReview } from "@/lib/portal/mutations";
import { putObject } from "@/lib/storage";

export type ActionState = { status: "idle" } | { status: "ok"; message: string } | { status: "error"; message: string };

/** Heads-up to the studio inbox. Never blocks the client's action if email fails. */
async function notifyStudio(key: string, title: string, clientLabel: string, lines: string[], path: string) {
  try {
    const { subject, html, text } = await studioNoticeEmail({ title, clientLabel, lines, url: `${siteUrl}${path}` });
    await sendEmail({ to: (await loadBusiness()).email, subject, html, text, template: "studio-notice", idempotencyKey: key });
  } catch (e) {
    console.error("[notify] failed", e);
  }
}

const label = (c: { clientId: string; name: string; company: string | null }) => `${c.clientId} · ${c.name}${c.company ? ` (${c.company})` : ""}`;

export async function saveBriefAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const code = String(form.get("code") ?? "");
  const submit = form.get("intent") === "submit";
  const raw: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("q__") && typeof v === "string") raw[k] = v;
  const r = await saveBrief(db, who, code, raw, submit);
  if (!r.ok) return { status: "error", message: r.error };
  if (submit) await notifyStudio(`brief:${code}`, `Brief received for ${code}`, label(client), ["The client has sent their brief."], `/admin`);
  refresh();
  return { status: "ok", message: submit ? "Brief sent. Thank you! We'll be in touch within one working day." : "Draft saved." };
}

export async function decideOnProofAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const decision = form.get("decision") === "APPROVED" ? "APPROVED" : "CHANGES_REQUESTED";
  const notes = String(form.get("notes") ?? "");
  const r = await decideOnProof(db, who, String(form.get("fileId") ?? ""), decision, notes);
  if (!r.ok) return { status: "error", message: r.error };
  if (decision === "CHANGES_REQUESTED") {
    await notifyStudio(`revision:${r.projectCode}:${r.revisionNumber}`, `Changes requested on ${r.projectCode} (revision ${r.revisionNumber}${r.isPaidExtra ? ", EXTRA" : ""})`, label(client), [notes], `/admin`);
  }
  kickJobs();
  refresh();
  if (decision === "APPROVED") return { status: "ok", message: "Approved. Thank you!" };
  return {
    status: "ok",
    message: r.isPaidExtra
      ? `Got it. This is revision ${r.revisionNumber}, beyond the rounds in your quote, so it's charged as an extra revision. We'll confirm the price before we start.`
      : `Got it. Revision ${r.revisionNumber} is with the team.`,
  };
}

export async function postMessageAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const code = String(form.get("code") ?? "");
  const body = String(form.get("body") ?? "");
  const r = await postMessage(db, who, code, body, (form.get("parentId") as string) || null);
  if (!r.ok) return { status: "error", message: r.error };
  await notifyStudio(`message:${r.messageId}`, `New message on ${code}: ${r.projectTitle}`, label(client), [body], `/admin`);
  refresh();
  return { status: "ok", message: "Sent. We reply within one working day." };
}

export async function uploadReferencesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const code = String(form.get("code") ?? "");
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f);
  const uploads = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
  const r = await addReferenceFiles(db, who, code, uploads, putObject);
  if (!r.ok) return { status: "error", message: r.error };
  await notifyStudio(`refs:${r.saved[0]}`, `${r.saved.length} reference file(s) on ${code}`, label(client), uploads.map((u) => u.name), `/admin`);
  refresh();
  return { status: "ok", message: `Uploaded ${r.saved.length} file${r.saved.length > 1 ? "s" : ""}.` };
}

export async function submitReviewAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const code = String(form.get("code") ?? "");
  const r = await submitReview(db, who, code, {
    rating: Number(form.get("rating") ?? 0),
    body: String(form.get("body") ?? ""),
    displayName: String(form.get("displayName") ?? ""),
    publish: form.get("publish") === "on",
  });
  if (!r.ok) return { status: "error", message: r.error };
  await notifyStudio(`review:${code}`, `New review on ${code}: ${form.get("rating")}/5`, label(client), [String(form.get("body") ?? "")], `/admin`);
  refresh();
  return { status: "ok", message: "Thank you! Reviews like yours help other clubs and brands find us." };
}

export async function requestProjectAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client, who } = await requireClient();
  const r = await requestNewProject(db, who, {
    services: form.getAll("services").map(String),
    message: String(form.get("message") ?? ""),
    timeline: String(form.get("timeline") ?? ""),
  });
  if (!r.ok) return { status: "error", message: r.error };
  await notifyStudio(`portal-request:${r.enquiryId}`, "New project request", label(client), [String(form.get("message") ?? "")], `/admin/leads`);
  return { status: "ok", message: "Request sent. We'll reply with a quote within one working day." };
}
