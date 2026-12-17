import { emit, type AppEvent } from "@/lib/automation/events";
import type { PrismaClient, ProjectStatus, StageName, StageStatus } from "@prisma/client";
import { nextSequenceId } from "@/lib/ids";
import { STAGES } from "@/lib/portal/data";
import { createInvoice } from "./billing";

export class ProjectError extends Error {}
const DAY = 86_400_000;
const live = { deletedAt: null } as const;

/**
 * Accepted quote → project with the six stages (Brief active) + a DRAFT deposit invoice
 * for the studio to check and send. One project per quote, never two.
 */
export async function createProjectFromQuote(db: PrismaClient, quoteId: string, now = new Date()) {
  const quote = await db.quote.findFirst({
    where: { id: quoteId, ...live },
    include: { project: true, items: { include: { rate: { include: { service: true } } } }, client: true },
  });
  if (!quote) throw new ProjectError("Quote not found.");
  if (quote.project) throw new ProjectError(`This quote already has project ${quote.project.code}.`);
  if (quote.status !== "ACCEPTED" || !quote.clientId) throw new ProjectError("Only an accepted quote can become a project.");

  const serviceSlugs = [...new Set(quote.items.map((i) => i.rate?.service?.slug).filter((s): s is string => !!s))];
  const names = quote.items.filter((i) => i.rate?.kind === "BASE" || i.rate?.kind === "PACKAGE").map((i) => i.description);
  const title = (names.length ? names.join(" + ") : `Project from ${quote.number}`).slice(0, 140);

  const project = await db.$transaction(async (tx) => {
    const code = await nextSequenceId(tx, "project", now);
    return tx.project.create({
      data: {
        code, clientId: quote.clientId!, quoteId: quote.id, title, serviceSlugs,
        revisionLimit: quote.revisionLimit ?? 2, status: "AWAITING_DEPOSIT",
        stages: { create: STAGES.map((name, i) => ({ name, position: i, status: i === 0 ? "ACTIVE" : "PENDING", startedAt: i === 0 ? now : null })) },
      },
    });
  });
  const deposit = quote.depositMinor > 0
    ? await createInvoice(db, { clientId: quote.clientId, projectId: project.id, type: "DEPOSIT", currency: quote.currency, amountMinor: quote.depositMinor, dueDate: new Date(now.getTime() + 3 * DAY) })
    : null;
  if (quote.enquiryId) await db.enquiry.update({ where: { id: quote.enquiryId }, data: { status: "CONVERTED" } });
  return { project, deposit };
}

/** A project without a quote (repeat client, agreed by phone...). */
export async function createProject(db: PrismaClient, p: { clientId: string; title: string; serviceSlugs: string[]; revisionLimit: number; dueDate?: Date | null }, now = new Date()) {
  const client = await db.client.findFirst({ where: { id: p.clientId, ...live } });
  if (!client) throw new ProjectError("Client not found.");
  return db.$transaction(async (tx) => {
    const code = await nextSequenceId(tx, "project", now);
    return tx.project.create({
      data: {
        code, clientId: client.id, title: p.title, serviceSlugs: p.serviceSlugs, revisionLimit: p.revisionLimit, dueDate: p.dueDate ?? null, status: "IN_PROGRESS",
        stages: { create: STAGES.map((name, i) => ({ name, position: i, status: i === 0 ? "ACTIVE" : "PENDING", startedAt: i === 0 ? now : null })) },
      },
    });
  });
}

/** Sets one stage. Marking a stage DONE starts the next pending one, so clients always see where things are. */
export async function setStage(db: PrismaClient, projectId: string, name: StageName, status: StageStatus, dueDate: Date | null, now = new Date()) {
  const events: AppEvent[] = [];
  await db.$transaction(async (tx) => {
    const stage = await tx.projectStage.findUnique({ where: { projectId_name: { projectId, name } } });
    if (!stage) throw new ProjectError("Stage not found.");
    await tx.projectStage.update({
      where: { id: stage.id },
      data: {
        status, dueDate,
        startedAt: status !== "PENDING" ? stage.startedAt ?? now : null,
        completedAt: status === "DONE" ? stage.completedAt ?? now : null,
      },
    });
    if (stage.status !== status) events.push({ type: "project.stage_changed", projectId, stage: name, status, at: now });
    if (status === "DONE" && stage.status !== "DONE") {
      const next = await tx.projectStage.findFirst({ where: { projectId, position: { gt: stage.position }, status: "PENDING" }, orderBy: { position: "asc" } });
      if (next) {
        await tx.projectStage.update({ where: { id: next.id }, data: { status: "ACTIVE", startedAt: now } });
        events.push({ type: "project.stage_changed", projectId, stage: next.name, status: "ACTIVE", at: now });
      }
      // Finishing the "Delivered" stage marks the project delivered (unless already paid)
      if (name === "DELIVERED") {
        const { count } = await tx.project.updateMany({ where: { id: projectId, status: { notIn: ["PAID", "CANCELLED", "DELIVERED"] } }, data: { status: "DELIVERED" } });
        if (count) events.push({ type: "project.delivered", projectId, at: now });
      }
    }
  });
  // Client update emails, final invoice, review request: queued once the change is saved
  for (const e of events) await emit(db, e);
}

export const ACTIVE_PROJECT: ProjectStatus[] = ["AWAITING_DEPOSIT", "DEPOSIT_PAID", "IN_PROGRESS", "REVISIONS"];
