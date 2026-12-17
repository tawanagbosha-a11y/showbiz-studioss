import { emit, type AppEvent } from "@/lib/automation/events";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { briefSectionsFor, type BriefAnswers } from "@/content/briefs";
import { uploadProblem } from "@/lib/security/virus-scan";
import { MAX_FILES_PER_UPLOAD, MAX_UPLOAD_BYTES, safeFilename, sniff } from "@/lib/storage/filetypes";

/**
 * Every portal write goes through here. Each one re-checks that the target belongs to
 * the signed-in client (`who.clientId`) inside the same query that changes it.
 */
export type Who = { clientId: string; userId: string };
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const NOT_FOUND = { ok: false as const, error: "We couldn't find that. It may have been removed." };
const live = { deletedAt: null } as const;

async function ownProject(db: PrismaClient, clientId: string, code: string) {
  return db.project.findFirst({ where: { code, clientId, ...live }, select: { id: true, code: true, title: true, status: true, serviceSlugs: true, briefSubmittedAt: true } });
}

// ---------- Brief ----------

export async function saveBrief(db: PrismaClient, who: Who, code: string, raw: Record<string, string>, submit: boolean): Promise<Result<{ missing?: string[] }>> {
  const project = await ownProject(db, who.clientId, code);
  if (!project) return NOT_FOUND;
  if (project.briefSubmittedAt) return { ok: false, error: "This brief was already sent. Message us to change anything." };
  if (project.status === "AWAITING_DEPOSIT") return { ok: false, error: "The brief opens once your deposit is paid." };
  const answers: BriefAnswers = {};
  const missing: string[] = [];
  for (const section of briefSectionsFor(project.serviceSlugs)) {
    answers[section.key] = {};
    for (const q of section.questions) {
      const v = (raw[`q__${section.key}__${q.id}`] ?? "").trim().slice(0, 4000);
      if (q.type === "select" && v && q.options && !q.options.includes(v)) continue;
      if (q.type === "color" && v && !/^#[0-9a-f]{6}$/i.test(v)) continue;
      if (v) answers[section.key][q.id] = v;
      else if (q.required) missing.push(q.label);
    }
  }
  if (submit && missing.length) return { ok: false, error: `Please answer: ${missing.join("; ")}.` };
  // Only write if still unsubmitted and still theirs (guards against a double submit).
  const { count } = await db.project.updateMany({
    where: { id: project.id, clientId: who.clientId, briefSubmittedAt: null },
    data: { brief: answers, briefSubmittedAt: submit ? new Date() : null },
  });
  if (count !== 1) return NOT_FOUND;
  if (submit) {
    await db.activityLog.create({ data: { actorId: who.userId, action: "brief.submitted", entityType: "project", entityId: project.id } });
  }
  return { ok: true };
}

// ---------- Approve / request changes ----------

export async function decideOnProof(
  db: PrismaClient, who: Who, fileId: string, decision: "APPROVED" | "CHANGES_REQUESTED", notes: string,
): Promise<Result<{ revisionNumber?: number; isPaidExtra?: boolean; projectCode: string }>> {
  const text = notes.trim().slice(0, 4000);
  if (decision === "CHANGES_REQUESTED" && text.length < 5) return { ok: false, error: "Tell us what to change, so we get it right." };
  let rev: AppEvent | null = null;
  const result = await db.$transaction(async (tx) => {
    const file = await tx.file.findFirst({
      where: { id: fileId, ...live, kind: "DELIVERABLE", project: { clientId: who.clientId, ...live } },
      select: { id: true, filename: true, project: { select: { id: true, code: true, revisionLimit: true } } },
    });
    if (!file?.project) return NOT_FOUND;
    // Atomic: only the first answer counts, so a double click can't use up two revisions.
    const { count } = await tx.file.updateMany({ where: { id: file.id, decision: null }, data: { decision, decidedAt: new Date() } });
    if (count !== 1) return { ok: false as const, error: "You've already answered on this design." };

    if (decision === "APPROVED") {
      await tx.activityLog.create({ data: { actorId: who.userId, action: "proof.approved", entityType: "file", entityId: file.id } });
      return { ok: true as const, projectCode: file.project.code };
    }
    const p = await tx.project.update({
      where: { id: file.project.id },
      data: { revisionsUsed: { increment: 1 }, status: "REVISIONS" },
      select: { revisionsUsed: true, revisionLimit: true },
    });
    const isPaidExtra = p.revisionsUsed > p.revisionLimit;
    const revision = await tx.revision.create({
      data: { projectId: file.project.id, number: p.revisionsUsed, notes: `On "${file.filename}": ${text}`, isPaidExtra },
    });
    rev = { type: "revision.requested", revisionId: revision.id, projectId: file.project.id, number: p.revisionsUsed, limit: p.revisionLimit, isPaidExtra };
    await tx.activityLog.create({ data: { actorId: who.userId, action: "proof.changes_requested", entityType: "file", entityId: file.id, meta: { revision: p.revisionsUsed, isPaidExtra } } });
    return { ok: true as const, revisionNumber: p.revisionsUsed, isPaidExtra, projectCode: file.project.code };
  });
  // Last included round used → offer a paid extra; beyond it → extra-revision invoice
  if (rev) await emit(db, rev);
  return result;
}

// ---------- Messages ----------

export async function postMessage(db: PrismaClient, who: Who, code: string, body: string, parentId?: string | null): Promise<Result<{ messageId: string; projectId: string; projectTitle: string }>> {
  const text = body.trim();
  if (text.length < 1) return { ok: false, error: "Write a message first." };
  if (text.length > 5000) return { ok: false, error: "That's a long one. Please keep it under 5,000 characters." };
  const project = await ownProject(db, who.clientId, code);
  if (!project) return NOT_FOUND;
  if (parentId) {
    const parent = await db.message.findFirst({ where: { id: parentId, projectId: project.id, parentId: null, ...live }, select: { id: true } });
    if (!parent) return NOT_FOUND; // can't reply into another project's thread
  }
  const recent = await db.message.count({ where: { authorId: who.userId, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= 10) return { ok: false, error: "Slow down a little. Try again in a minute." };
  const m = await db.message.create({ data: { projectId: project.id, authorId: who.userId, parentId: parentId || null, body: text } });
  return { ok: true, messageId: m.id, projectId: project.id, projectTitle: project.title };
}

// ---------- Reference uploads ----------

export type Upload = { name: string; bytes: Uint8Array };

export async function addReferenceFiles(
  db: PrismaClient, who: Who, code: string, uploads: Upload[], put: (key: string, data: Uint8Array) => Promise<void>,
): Promise<Result<{ saved: string[] }>> {
  const project = await ownProject(db, who.clientId, code);
  if (!project) return NOT_FOUND;
  const files = uploads.filter((u) => u.bytes.length > 0);
  if (!files.length) return { ok: false, error: "Choose at least one file." };
  if (files.length > MAX_FILES_PER_UPLOAD) return { ok: false, error: `Up to ${MAX_FILES_PER_UPLOAD} files at a time, please.` };
  const checked = [];
  for (const f of files) {
    if (f.bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: `"${f.name}" is over 20 MB. For big files, share a Google Drive or WeTransfer link in a message.` };
    const kind = sniff(f.bytes, f.name);
    if (!kind) return { ok: false, error: `"${f.name}" isn't a file type we accept, or its name doesn't match what's inside.` };
    const virus = await uploadProblem(f.bytes, f.name);
    if (virus) return { ok: false, error: virus };
    checked.push({ ...f, mime: kind.mime, filename: safeFilename(f.name) });
  }
  const saved: string[] = [];
  for (const f of checked) {
    const key = `projects/${project.id}/ref-${Date.now()}-${randomBytes(6).toString("hex")}-${f.filename}`;
    await put(key, f.bytes);
    const row = await db.file.create({
      data: { projectId: project.id, kind: "REFERENCE", storageKey: key, filename: f.filename, mimeType: f.mime, sizeBytes: f.bytes.length, uploadedById: who.userId },
    });
    saved.push(row.id);
  }
  await db.activityLog.create({ data: { actorId: who.userId, action: "files.reference_uploaded", entityType: "project", entityId: project.id, meta: { count: saved.length } } });
  return { ok: true, saved };
}

// ---------- Review after delivery ----------

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, "Pick 1 to 5 stars.").max(5),
  body: z.string().trim().max(2000).optional().default(""),
  displayName: z.string().trim().max(120).optional().default(""),
  publish: z.boolean(),
});

export async function submitReview(db: PrismaClient, who: Who, code: string, input: z.input<typeof reviewSchema>): Promise<Result> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const project = await ownProject(db, who.clientId, code);
  if (!project) return NOT_FOUND;
  if (project.status !== "DELIVERED" && project.status !== "PAID") return { ok: false, error: "You can review once the project is delivered." };
  const r = parsed.data;
  try {
    await db.review.create({
      data: {
        projectId: project.id, clientId: who.clientId, rating: r.rating, body: r.body || null, displayName: r.displayName || null,
        // Only ever shown publicly if the client says yes here. The studio still chooses which to feature.
        approvedForPublicAt: r.publish ? new Date() : null,
      },
    });
  } catch {
    return { ok: false, error: "You've already reviewed this project. Thank you!" };
  }
  await db.activityLog.create({ data: { actorId: who.userId, action: "review.submitted", entityType: "project", entityId: project.id, meta: { rating: r.rating, publish: r.publish } } });
  return { ok: true };
}

// ---------- Request a new project ----------

const newProjectSchema = z.object({
  services: z.array(z.string().max(60)).max(10),
  message: z.string().trim().min(10, "Tell us a little about the project (10+ characters).").max(4000),
  timeline: z.string().trim().max(60).optional().default(""),
});

export async function requestNewProject(db: PrismaClient, who: Who, input: z.input<typeof newProjectSchema>): Promise<Result<{ enquiryId: string }>> {
  const parsed = newProjectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const client = await db.client.findFirst({ where: { id: who.clientId, ...live } });
  if (!client) return NOT_FOUND;
  const valid = await db.service.findMany({ where: { slug: { in: parsed.data.services }, active: true }, select: { slug: true } });
  const recent = await db.enquiry.count({ where: { clientId: client.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
  if (recent >= 5) return { ok: false, error: "You've sent a few requests today. We'll be in touch, or message us on WhatsApp." };
  const e = await db.enquiry.create({
    data: {
      clientId: client.id, name: client.name, email: client.email, phone: client.phone, company: client.company,
      country: client.country, city: client.city, industry: client.industry,
      services: valid.map((v) => v.slug), timeline: parsed.data.timeline, message: parsed.data.message,
      source: "client portal", socialHandles: [], consentAt: client.consentAt ?? new Date(), consentVersion: client.consentVersion,
    },
  });
  await db.activityLog.create({ data: { actorId: who.userId, action: "enquiry.portal_request", entityType: "enquiry", entityId: e.id } });
  return { ok: true, enquiryId: e.id };
}
