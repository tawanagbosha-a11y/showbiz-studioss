import type { PrismaClient, StageName } from "@prisma/client";
import { balanceDue, finalsUnlocked } from "./billing";

/**
 * Every portal read goes through here, and every query is filtered by the signed-in
 * client's id. Pages never query the database directly. Asking for something that
 * belongs to another client returns null (shown as "not found"), never their data.
 */

export const STAGES: StageName[] = ["BRIEF", "CONCEPT", "DESIGN", "REVISIONS", "FINAL", "DELIVERED"];
export const STAGE_LABEL: Record<StageName, string> = {
  BRIEF: "Brief", CONCEPT: "Concept", DESIGN: "Design", REVISIONS: "Revisions", FINAL: "Final", DELIVERED: "Delivered",
};

const live = { deletedAt: null } as const;
const invoiceSelect = {
  id: true, number: true, type: true, status: true, amountMinor: true, taxMinor: true, currency: true, dueDate: true, paidAt: true, createdAt: true,
  payments: { where: live, select: { id: true, status: true, amountMinor: true, currency: true, method: true, provider: true, receivedAt: true, createdAt: true, receiptNumber: true, feeMinor: true, note: true } },
} as const;

/** The stage the project is in now (first ACTIVE, else first not DONE). */
export function currentStage(stages: { name: StageName; status: string }[]): StageName {
  const active = stages.find((s) => s.status === "ACTIVE") ?? stages.find((s) => s.status !== "DONE");
  return active?.name ?? (stages.length ? "DELIVERED" : "BRIEF");
}

type NextAction = { label: string; href: string; tone: "action" | "waiting" | "done" };

export function nextAction(p: {
  code: string; status: string; briefSubmittedAt: Date | null;
  pendingProofs: number; hasReview: boolean; due: Record<string, number>; unlocked: boolean; depositOpen: boolean;
}): NextAction {
  const base = `/portal/projects/${p.code}`;
  if (p.status === "CANCELLED") return { label: "Project cancelled", href: base, tone: "done" };
  if (p.depositOpen) return { label: "Pay your deposit to start", href: "/portal/billing", tone: "action" };
  if (!p.briefSubmittedAt) return { label: "Fill in your brief", href: `${base}#brief`, tone: "action" };
  if (p.pendingProofs > 0) return { label: `Review ${p.pendingProofs} new design${p.pendingProofs > 1 ? "s" : ""}`, href: `${base}#files`, tone: "action" };
  if ((p.status === "DELIVERED" || p.status === "PAID") && !p.unlocked) return { label: "Pay the balance to unlock final files", href: "/portal/billing", tone: "action" };
  if ((p.status === "DELIVERED" || p.status === "PAID") && !p.hasReview) return { label: "Tell us how we did", href: `${base}#review`, tone: "action" };
  if (p.status === "DELIVERED" || p.status === "PAID") return { label: "All done: download your files", href: `${base}#files`, tone: "done" };
  return { label: "We're working on it", href: base, tone: "waiting" };
}

export async function getDashboard(db: PrismaClient, clientId: string) {
  const projects = await db.project.findMany({
    where: { clientId, ...live },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, code: true, title: true, status: true, dueDate: true, briefSubmittedAt: true, revisionLimit: true, revisionsUsed: true,
      stages: { orderBy: { position: "asc" }, select: { name: true, status: true } },
      invoices: { where: live, select: invoiceSelect },
      review: { select: { id: true } },
      _count: { select: { files: { where: { ...live, kind: "DELIVERABLE", decision: null } } } },
    },
  });
  const invoices = await db.invoice.findMany({ where: { clientId, ...live }, select: invoiceSelect });
  const unread = await db.message.count({
    where: { project: { clientId }, ...live, readAt: null, author: { role: "ADMIN" } },
  });
  return {
    balance: balanceDue(invoices),
    unreadMessages: unread,
    projects: projects.map((p) => {
      const unlocked = finalsUnlocked(p.status, p.invoices);
      const depositOpen = p.invoices.some((i) => i.type === "DEPOSIT" && (i.status === "SENT" || i.status === "OVERDUE"));
      return {
        ...p,
        stage: currentStage(p.stages),
        due: balanceDue(p.invoices),
        unlocked,
        next: nextAction({
          code: p.code, status: p.status, briefSubmittedAt: p.briefSubmittedAt, pendingProofs: p._count.files,
          hasReview: !!p.review, due: balanceDue(p.invoices), unlocked, depositOpen,
        }),
      };
    }),
  };
}

export async function getProject(db: PrismaClient, clientId: string, code: string) {
  const p = await db.project.findFirst({
    where: { code, clientId, ...live },
    include: {
      stages: { orderBy: { position: "asc" } },
      files: { where: live, orderBy: { createdAt: "desc" }, select: { id: true, kind: true, filename: true, mimeType: true, sizeBytes: true, decision: true, decidedAt: true, createdAt: true, uploadedById: true } },
      revisions: { where: live, orderBy: { number: "asc" } },
      invoices: { where: live, select: invoiceSelect },
      review: true,
      quote: { select: { number: true, publicToken: true } },
      messages: {
        where: { ...live, parentId: null },
        orderBy: { createdAt: "asc" },
        include: {
          author: { select: { id: true, role: true, name: true } },
          replies: { where: live, orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, role: true, name: true } } } },
        },
      },
    },
  });
  if (!p) return null;
  return { ...p, stage: currentStage(p.stages), unlocked: finalsUnlocked(p.status, p.invoices), due: balanceDue(p.invoices) };
}

/** Marks the studio's messages on a project as read by the client. Scoped like everything else. */
export async function markStudioMessagesRead(db: PrismaClient, clientId: string, projectId: string) {
  await db.message.updateMany({
    where: { projectId, project: { clientId }, readAt: null, author: { role: "ADMIN" } },
    data: { readAt: new Date() },
  });
}

/**
 * A file the client may download, or null. Finals stay locked until the balance clears.
 * Proof-of-payment files belong to payments, not projects, so they're never served here.
 */
export async function getDownloadableFile(db: PrismaClient, clientId: string, code: string, fileId: string) {
  const file = await db.file.findFirst({
    where: { id: fileId, ...live, project: { code, clientId, ...live }, kind: { in: ["REFERENCE", "DELIVERABLE", "FINAL"] } },
    include: { project: { select: { status: true, invoices: { where: live, select: invoiceSelect } } } },
  });
  if (!file || !file.project) return null;
  if (file.kind === "FINAL" && !finalsUnlocked(file.project.status, file.project.invoices)) return { locked: true as const };
  return { locked: false as const, storageKey: file.storageKey, filename: file.filename, mimeType: file.mimeType, sizeBytes: file.sizeBytes };
}

export async function getBilling(db: PrismaClient, clientId: string) {
  const [quotes, invoices] = await Promise.all([
    db.quote.findMany({
      where: { clientId, ...live },
      orderBy: { createdAt: "desc" },
      select: { number: true, publicToken: true, status: true, totalMinor: true, currency: true, createdAt: true, validUntil: true, acceptedAt: true },
    }),
    db.invoice.findMany({
      where: { clientId, ...live, status: { not: "DRAFT" } },
      orderBy: { createdAt: "desc" },
      select: { ...invoiceSelect, project: { select: { code: true, title: true } } },
    }),
  ]);
  const payments = invoices
    .flatMap((i) => i.payments.map((p) => ({ ...p, invoiceNumber: i.number })))
    .sort((a, b) => +(b.receivedAt ?? b.createdAt) - +(a.receivedAt ?? a.createdAt));
  return { quotes, invoices, payments, balance: balanceDue(invoices) };
}

export async function getInvoiceForClient(db: PrismaClient, clientId: string, number: string) {
  return db.invoice.findFirst({
    where: { number, clientId, ...live, status: { not: "DRAFT" } },
    include: {
      client: { select: { clientId: true, name: true, company: true, email: true, city: true, country: true } },
      project: { select: { code: true, title: true } },
      payments: { where: live },
    },
  });
}
