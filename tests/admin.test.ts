import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteJobsFor } from "./helpers";
import { csvCell, toCsv } from "@/lib/admin/csv";
import { toUsdMinor } from "@/lib/admin/fx";
import { computeReport } from "@/lib/admin/reports";
import { enquiryColumn, projectColumn, statusForColumn } from "@/lib/admin/pipeline";
import { adminSessionValid, ADMIN_IDLE_MINUTES } from "@/lib/admin/session";
import { BillingError, draftBalanceInvoice, isOverdue, markInvoiceSent, recordPayment, voidInvoice } from "@/lib/admin/billing";
import { createProjectFromQuote, ProjectError, setStage } from "@/lib/admin/projects";
import { finalsUnlocked } from "@/lib/portal/billing";

// ---------- Pure helpers ----------

describe("CSV export", () => {
  it("neutralises spreadsheet formulas (CSV injection)", () => {
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell("+27 82 000")).toBe("'+27 82 000");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-1+2")).toBe("'-1+2");
  });
  it("keeps plain and negative numbers as numbers", () => {
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell(250)).toBe("250");
  });
  it("quotes commas, quotes and new lines; formats dates; blanks nulls", () => {
    expect(csvCell('Moyo, "Rudo"')).toBe('"Moyo, ""Rudo"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-17");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["A", "B"], [[1, "x"]])).toBe("\uFEFFA,B\r\n1,x\r\n");
  });
});

describe("FX + reports maths", () => {
  const fx = { USD: { rate: 1 }, ZAR: { rate: 20 } };
  it("converts to USD and refuses unknown currencies", () => {
    expect(toUsdMinor(200_00, "ZAR", fx)).toBe(10_00);
    expect(toUsdMinor(100, "EUR", fx)).toBeNull();
  });
  it("splits revenue by industry, country and service; counts conversion", () => {
    const r = computeReport(
      [
        { amountMinor: 300_00, currency: "USD", industry: "SPORTS", country: "ZW", services: ["logo", "poster"] },
        { amountMinor: 2000_00, currency: "ZAR", industry: "FASHION", country: "ZA", services: [] },
        { amountMinor: 50_00, currency: "EUR", industry: "SPORTS", country: "DE", services: ["logo"] },
      ],
      [{ source: "Instagram", becameClient: true }, { source: "Instagram", becameClient: false }, { source: null, becameClient: false }, { source: "Referral", becameClient: true }],
      [{ status: "ACCEPTED" }, { status: "SENT" }, { status: "DECLINED" }, { status: "DRAFT" }],
      fx,
    );
    expect(r.totalUsd).toBe(400_00);
    expect(r.unconverted).toEqual({ EUR: 50_00 });
    expect(r.byIndustry).toEqual([{ key: "SPORTS", usdMinor: 300_00, share: 0.75 }, { key: "FASHION", usdMinor: 100_00, share: 0.25 }]);
    expect(r.byCountry.map((x) => x.key)).toEqual(["ZW", "ZA"]);
    expect(Object.fromEntries(r.byService.map((x) => [x.key, x.usdMinor]))).toEqual({ logo: 150_00, poster: 150_00, "(no service recorded)": 100_00 });
    expect(r.leadToClient).toBe(0.5);
    expect(r.leadSources[0]).toEqual({ key: "Instagram", leads: 2, clients: 1, rate: 0.5 });
    expect(r.leadSources.find((s) => s.key === "(not recorded)")?.leads).toBe(1);
    expect(r.quotesSent).toBe(3); // drafts don't count
    expect(r.quoteAcceptance).toBeCloseTo(1 / 3);
  });
  it("service split never loses a cent", () => {
    const r = computeReport([{ amountMinor: 100, currency: "USD", industry: "X", country: "ZW", services: ["a", "b", "c"] }], [], [], fx);
    expect(r.byService.reduce((s, x) => s + x.usdMinor, 0)).toBe(100);
  });
});

describe("Pipeline columns", () => {
  it("maps leads and projects to the 7 columns", () => {
    expect(enquiryColumn("NEW", false)).toBe("LEAD");
    expect(enquiryColumn("CONTACTED", true)).toBe("QUOTED");
    expect(enquiryColumn("QUOTED", false)).toBe("QUOTED");
    expect(enquiryColumn("CLOSED", true)).toBeNull();
    expect(projectColumn("AWAITING_DEPOSIT")).toBe("QUOTED");
    expect(projectColumn("DEPOSIT_PAID")).toBe("DEPOSIT_PAID");
    expect(projectColumn("PAID")).toBe("PAID");
    expect(projectColumn("CANCELLED")).toBeNull();
  });
  it("projects can't be moved back to Lead", () => {
    expect(statusForColumn("LEAD")).toBeNull();
    expect(statusForColumn("QUOTED")).toBe("AWAITING_DEPOSIT");
    expect(statusForColumn("REVISIONS")).toBe("REVISIONS");
  });
});

describe("Admin session rules", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  const fresh = { kind: "ADMIN", expiresAt: new Date(now.getTime() + 3600_000), lastSeenAt: new Date(now.getTime() - 60_000) };
  const admin = { role: "ADMIN", deletedAt: null, twoFactorEnabledAt: new Date("2026-12-01") };
  it("accepts a fresh admin session with 2FA", () => expect(adminSessionValid(fresh, admin, now)).toBe(true));
  it("2FA is mandatory", () => expect(adminSessionValid(fresh, { ...admin, twoFactorEnabledAt: null }, now)).toBe(false));
  it("signs out after the idle limit", () => {
    const idle = { ...fresh, lastSeenAt: new Date(now.getTime() - (ADMIN_IDLE_MINUTES + 1) * 60_000) };
    expect(adminSessionValid(idle, admin, now)).toBe(false);
  });
  it("rejects expired sessions, client sessions, clients and deleted admins", () => {
    expect(adminSessionValid({ ...fresh, expiresAt: new Date(now.getTime() - 1) }, admin, now)).toBe(false);
    expect(adminSessionValid({ ...fresh, kind: "CLIENT" }, admin, now)).toBe(false);
    expect(adminSessionValid(fresh, { ...admin, role: "CLIENT" }, now)).toBe(false);
    expect(adminSessionValid(fresh, { ...admin, deletedAt: now }, now)).toBe(false);
  });
});

// ---------- Projects + money against the database ----------

const db = new PrismaClient();
const TAG = "admin-test";
let clientId: string, quoteId: string;

async function cleanup() {
  const clients = await db.client.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = clients.map((c) => c.id);
  const pids = (await db.project.findMany({ where: { clientId: { in: ids } }, select: { id: true } })).map((p) => p.id);
  const iids = (await db.invoice.findMany({ where: { clientId: { in: ids } }, select: { id: true } })).map((i) => i.id);
  const qids = (await db.quote.findMany({ where: { clientId: { in: ids } }, select: { id: true } })).map((q) => q.id);
  await deleteJobsFor(db, [...pids, ...iids, ...qids]);
  await db.payment.deleteMany({ where: { invoiceId: { in: iids } } });
  await db.invoice.deleteMany({ where: { id: { in: iids } } });
  await db.projectStage.deleteMany({ where: { projectId: { in: pids } } });
  await db.project.deleteMany({ where: { id: { in: pids } } });
  await db.quote.deleteMany({ where: { clientId: { in: ids } } });
  await db.enquiry.deleteMany({ where: { email: { startsWith: TAG } } });
  await db.client.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  await cleanup();
  const enquiry = await db.enquiry.create({ data: { name: "Admin Test", email: `${TAG}@example.com`, industry: "SPORTS", country: "ZW", status: "QUOTED", services: [], socialHandles: [] } });
  const c = await db.client.create({ data: { clientId: `TEST-${TAG}`, name: "Admin Test", industry: "SPORTS", email: `${TAG}@example.com`, country: "ZW" } });
  clientId = c.id;
  const q = await db.quote.create({
    data: {
      number: `Q-${TAG}`, publicToken: `${TAG}-token-xxxxxxxxxxxxxxxxxxxx`, enquiryId: enquiry.id, clientId, status: "ACCEPTED", country: "ZW", currency: "USD", fxRate: 1,
      subtotalMinor: 600_00, taxMinor: 0, totalMinor: 600_00, depositPct: 50, depositMinor: 300_00, revisionLimit: 3, validUntil: new Date(Date.now() + 864e5),
    },
  });
  quoteId = q.id;
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("Quote → project → payments", () => {
  let projectId: string, depositId: string;

  it("creates the project with 6 stages and a draft deposit invoice", async () => {
    const { project, deposit } = await createProjectFromQuote(db, quoteId);
    projectId = project.id; depositId = deposit!.id;
    expect(project.code).toMatch(/^P-\d{4}-\d{4,}$/);
    expect(project.status).toBe("AWAITING_DEPOSIT");
    expect(project.revisionLimit).toBe(3);
    const stages = await db.projectStage.findMany({ where: { projectId }, orderBy: { position: "asc" } });
    expect(stages.map((s) => s.status)).toEqual(["ACTIVE", "PENDING", "PENDING", "PENDING", "PENDING", "PENDING"]);
    expect(deposit).toMatchObject({ type: "DEPOSIT", status: "DRAFT", amountMinor: 300_00, currency: "USD" });
    expect(deposit!.number).toMatch(/^INV-\d{4}-\d{4,}$/);
    const e = await db.enquiry.findFirst({ where: { email: `${TAG}@example.com` } });
    expect(e?.status).toBe("CONVERTED");
  });

  it("never makes two projects from one quote", async () => {
    await expect(createProjectFromQuote(db, quoteId)).rejects.toBeInstanceOf(ProjectError);
  });

  it("refuses more than what's due, then a full deposit moves the project to Deposit paid", async () => {
    await expect(recordPayment(db, { invoiceId: depositId, method: "CASH", amountMinor: 300_01 })).rejects.toBeInstanceOf(BillingError);
    const part = await recordPayment(db, { invoiceId: depositId, method: "MOBILE_MONEY", amountMinor: 100_00, reference: "EC123" });
    expect(part.fullyPaid).toBe(false);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: depositId } })).status).toBe("SENT");
    const rest = await recordPayment(db, { invoiceId: depositId, method: "BANK_TRANSFER" });
    expect(rest.payment.amountMinor).toBe(200_00);
    expect(rest.fullyPaid).toBe(true);
    expect(rest.projectStatus).toBe("DEPOSIT_PAID");
    await expect(recordPayment(db, { invoiceId: depositId, method: "CASH" })).rejects.toThrow(/already paid/);
  });

  it("can't void an invoice that has money on it", async () => {
    await expect(voidInvoice(db, depositId)).rejects.toThrow(/can't be voided/);
  });

  it("finishing a stage starts the next one; finishing Delivered marks the project delivered", async () => {
    await setStage(db, projectId, "BRIEF", "DONE", null);
    const concept = await db.projectStage.findUniqueOrThrow({ where: { projectId_name: { projectId, name: "CONCEPT" } } });
    expect(concept.status).toBe("ACTIVE");
    await setStage(db, projectId, "DELIVERED", "DONE", null);
    expect((await db.project.findUniqueOrThrow({ where: { id: projectId } })).status).toBe("DELIVERED");
  });

  it("balance invoice = quote total minus deposit; paying it marks the project Paid and unlocks finals", async () => {
    const bal = await draftBalanceInvoice(db, projectId);
    expect(bal).toMatchObject({ type: "BALANCE", amountMinor: 300_00, status: "DRAFT" });
    await expect(draftBalanceInvoice(db, projectId)).rejects.toThrow(/Nothing left/);
    const sent = await markInvoiceSent(db, bal.id);
    expect(sent.status).toBe("SENT");
    expect(isOverdue({ status: "SENT", dueDate: new Date(Date.now() - 1000) })).toBe(true);
    const r = await recordPayment(db, { invoiceId: bal.id, method: "CASH" });
    expect(r.projectStatus).toBe("PAID");
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { invoices: { include: { payments: true } } } });
    expect(finalsUnlocked(p.status, p.invoices)).toBe(true);
  });

  it("a voided draft frees the amount to be billed again", async () => {
    const extra = await db.invoice.findFirst({ where: { projectId, type: "BALANCE" } });
    expect(extra).not.toBeNull();
    const draft = await db.invoice.create({ data: { number: `INV-${TAG}-X`, clientId, projectId, type: "EXTRA", currency: "USD", amountMinor: 50_00, dueDate: new Date() } });
    const v = await voidInvoice(db, draft.id);
    expect(v.status).toBe("VOID");
    await expect(recordPayment(db, { invoiceId: draft.id, method: "CASH" })).rejects.toThrow(/voided/);
  });
});
