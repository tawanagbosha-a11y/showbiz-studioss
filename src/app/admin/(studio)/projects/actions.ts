"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { statusEvents } from "@/lib/automation/status";
import { uploadProblem } from "@/lib/security/virus-scan";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { BillingError, draftBalanceInvoice } from "@/lib/admin/billing";
import { createProject, createProjectFromQuote, ProjectError, setStage } from "@/lib/admin/projects";
import { siteUrl } from "@/config/seo";
import { sendEmail } from "@/lib/email/send";
import { studioReplyEmail } from "@/lib/email/templates";
import { putObject } from "@/lib/storage";
import { MAX_FILES_PER_UPLOAD, MAX_UPLOAD_BYTES, safeFilename, sniff } from "@/lib/storage/filetypes";

const id = z.string().min(1);
const optDate = z.string().trim().transform((v, ctx) => {
  if (!v) return null;
  const d = new Date(`${v}T17:00:00Z`); // end of the working day in Harare
  if (Number.isNaN(d.getTime())) { ctx.addIssue({ code: "custom", message: "Pick a valid date" }); return z.NEVER; }
  return d;
});

/** Domain errors (project/billing rules) are shown to the admin as-is. */
const wrap = async <T,>(fn: () => Promise<T>) => {
  try { return await fn(); } catch (e) {
    if (e instanceof ProjectError || e instanceof BillingError) throw new AdminError(e.message);
    throw e;
  }
};

async function notifyClient(projectId: string, key: string, lines: string[]) {
  const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { client: true } });
  const mail = await studioReplyEmail({ name: p.client.name, project: `${p.title} (${p.code})`, lines, url: `${siteUrl}/portal/projects/${p.code}` });
  const r = await sendEmail({ to: p.client.email, ...mail, template: "studioReply", idempotencyKey: key });
  return r.status === "FAILED" ? " Email to the client FAILED: check email settings." : " Client emailed.";
}

export async function createProjectFromQuoteAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.created_from_quote", "project", () => wrap(async () => {
    const { project, deposit } = await createProjectFromQuote(db, id.parse(f.get("quoteId")));
    return { id: project.id, message: `Created ${project.code}${deposit ? ` and drafted deposit invoice ${deposit.number} (check it, then send it from Invoices)` : ""}.`, meta: { code: project.code, deposit: deposit?.number } };
  }));
}

export async function createProjectAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.created", "project", () => wrap(async () => {
    const d = z.object({
      clientId: id,
      title: z.string().trim().min(3, "Give the project a title").max(140),
      revisionLimit: z.coerce.number().int().min(0).max(20),
      dueDate: optDate,
    }).parse(Object.fromEntries(f));
    const services = f.getAll("services").map(String).filter(Boolean);
    const p = await createProject(db, { ...d, serviceSlugs: services });
    return { id: p.id, message: `Created ${p.code}.`, meta: { code: p.code } };
  }));
}

export async function updateProjectAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.updated", "project", async () => {
    const d = z.object({
      id,
      title: z.string().trim().min(3).max(140),
      status: z.enum(["AWAITING_DEPOSIT", "DEPOSIT_PAID", "IN_PROGRESS", "REVISIONS", "DELIVERED", "PAID", "CANCELLED"]),
      revisionLimit: z.coerce.number().int().min(0).max(20),
      dueDate: optDate,
    }).parse(Object.fromEntries(f));
    const before = await db.project.findUniqueOrThrow({ where: { id: d.id } });
    await db.project.update({ where: { id: d.id }, data: { title: d.title, status: d.status, revisionLimit: d.revisionLimit, dueDate: d.dueDate } });
    await statusEvents(d.id, before.status, d.status);
    return { id: d.id, message: "Saved.", meta: { code: before.code, ...(before.status !== d.status ? { from: before.status, to: d.status } : {}) } };
  });
}

export async function saveInternalNotes(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.notes_updated", "project", async () => {
    const pid = id.parse(f.get("id"));
    const notes = z.string().max(20_000).parse(f.get("internalNotes") ?? "").trim();
    await db.project.update({ where: { id: pid }, data: { internalNotes: notes || null } });
    return { id: pid, message: "Notes saved." };
  });
}

export async function setStageAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.stage_updated", "project", () => wrap(async () => {
    const d = z.object({
      projectId: id,
      name: z.enum(["BRIEF", "CONCEPT", "DESIGN", "REVISIONS", "FINAL", "DELIVERED"]),
      status: z.enum(["PENDING", "ACTIVE", "DONE"]),
      dueDate: optDate,
    }).parse(Object.fromEntries(f));
    await setStage(db, d.projectId, d.name, d.status, d.dueDate);
    return { id: d.projectId, message: "Stage saved.", meta: { stage: d.name, status: d.status } };
  }));
}

export async function uploadDeliverablesAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.files_uploaded", "project", async (admin) => {
    const pid = id.parse(f.get("projectId"));
    const kind = z.enum(["DELIVERABLE", "FINAL"]).parse(f.get("kind"));
    const notify = f.get("notify") === "on";
    const project = await db.project.findFirst({ where: { id: pid, deletedAt: null } });
    if (!project) throw new AdminError("Project not found.");
    const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    if (!files.length) throw new AdminError("Choose at least one file.");
    if (files.length > MAX_FILES_PER_UPLOAD) throw new AdminError(`Up to ${MAX_FILES_PER_UPLOAD} files at a time.`);
    const checked = [];
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) throw new AdminError(`"${file.name}" is over 20 MB. Share big files as a link in a message.`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const k = sniff(bytes, file.name);
      if (!k) throw new AdminError(`"${file.name}" isn't an accepted file type, or its name doesn't match its contents.`);
      const virus = await uploadProblem(bytes, file.name);
      if (virus) throw new AdminError(virus);
      checked.push({ bytes, mime: k.mime, filename: safeFilename(file.name) });
    }
    const names: string[] = [];
    for (const c of checked) {
      const key = `projects/${project.id}/${kind.toLowerCase()}-${Date.now()}-${randomBytes(6).toString("hex")}-${c.filename}`;
      await putObject(key, c.bytes);
      await db.file.create({ data: { projectId: project.id, kind, storageKey: key, filename: c.filename, mimeType: c.mime, sizeBytes: c.bytes.length, uploadedById: admin.id } });
      names.push(c.filename);
    }
    let note = "";
    if (notify) {
      const what = kind === "FINAL" ? "Your final files are ready. They unlock for download once the balance is paid." : "New designs are ready for you to review and approve.";
      note = await notifyClient(project.id, `files:${project.id}:${Date.now()}`, [what, names.join(", ")]);
    }
    return { id: project.id, message: `Uploaded ${names.length} ${kind === "FINAL" ? "final" : "proof"} file${names.length > 1 ? "s" : ""}.${note}`, meta: { kind, files: names } };
  });
}

export async function deleteFileAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.file_removed", "file", async () => {
    const fid = id.parse(f.get("fileId"));
    const file = await db.file.update({ where: { id: fid }, data: { deletedAt: new Date() } });
    return { id: fid, message: "File removed from the portal.", meta: { filename: file.filename, projectId: file.projectId } };
  });
}

export async function replyAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.message_sent", "project", async (admin) => {
    const pid = id.parse(f.get("projectId"));
    const body = z.string().trim().min(1, "Write a message first.").max(5000).parse(f.get("body") ?? "");
    const msg = await db.message.create({ data: { projectId: pid, authorId: admin.id, body } });
    await db.message.updateMany({ where: { projectId: pid, readAt: null, author: { role: "CLIENT" } }, data: { readAt: new Date() } });
    const note = await notifyClient(pid, `studio-reply:${msg.id}`, [body]);
    return { id: pid, message: `Message sent.${note}` };
  });
}

export async function markReadAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.messages_read", "project", async () => {
    const pid = id.parse(f.get("projectId"));
    const { count } = await db.message.updateMany({ where: { projectId: pid, readAt: null, author: { role: "CLIENT" } }, data: { readAt: new Date() } });
    return { id: pid, message: `${count} marked read.` };
  });
}

export async function setRevisionAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("project.revision_updated", "revision", async () => {
    const rid = id.parse(f.get("revisionId"));
    const status = z.enum(["REQUESTED", "IN_PROGRESS", "DONE"]).parse(f.get("status"));
    await db.revision.update({ where: { id: rid }, data: { status } });
    return { id: rid, message: "Saved.", meta: { status } };
  });
}

export async function draftBalanceAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("invoice.created", "invoice", () => wrap(async () => {
    const inv = await draftBalanceInvoice(db, id.parse(f.get("projectId")));
    return { id: inv.id, message: `Drafted ${inv.number}. Check it, then send it from Invoices.`, meta: { number: inv.number, type: "BALANCE" } };
  }));
}
