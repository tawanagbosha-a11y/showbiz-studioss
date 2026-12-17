import { audit, getAdmin } from "@/lib/admin/session";
import { minorToDecimal, toCsv } from "@/lib/admin/csv";
import { invoiceTotals } from "@/lib/portal/billing";
import { db } from "@/lib/db";

const day = (v: string | null, fallback: Date) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : fallback);

/** CSV export of invoices or payments for a date range (by issue date / date received). */
export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const what = sp.get("what") === "payments" ? "payments" : "invoices";
  const now = new Date();
  const from = day(sp.get("from"), new Date(Date.UTC(now.getUTCFullYear(), 0, 1)));
  const to = new Date(day(sp.get("to"), now).getTime() + 86_400_000); // inclusive

  let csv: string;
  if (what === "invoices") {
    const rows = await db.invoice.findMany({
      where: { deletedAt: null, createdAt: { gte: from, lt: to } }, orderBy: { number: "asc" },
      include: { client: true, project: { select: { code: true, title: true } }, payments: { where: { deletedAt: null } } },
    });
    csv = toCsv(
      ["Invoice", "Issued", "Due", "Status", "Type", "Client ID", "Client", "Company", "Country", "Project", "Currency", "Net", "Tax", "Total", "Paid", "Balance", "Paid on"],
      rows.map((i) => {
        const t = invoiceTotals(i);
        return [i.number, i.createdAt, i.dueDate, i.status, i.type, i.client.clientId, i.client.name, i.client.company, i.client.country, i.project?.code,
          i.currency, minorToDecimal(i.amountMinor), minorToDecimal(i.taxMinor), minorToDecimal(t.total), minorToDecimal(t.paid), minorToDecimal(i.status === "VOID" ? 0 : t.due), i.paidAt];
      }),
    );
  } else {
    const rows = await db.payment.findMany({
      where: { deletedAt: null, receivedAt: { gte: from, lt: to } }, orderBy: { receivedAt: "asc" },
      include: { invoice: { include: { client: true, project: { select: { code: true } } } } },
    });
    csv = toCsv(
      ["Received", "Invoice", "Client ID", "Client", "Project", "Method", "Provider", "Reference", "Status", "Currency", "Amount"],
      rows.map((p) => [p.receivedAt, p.invoice.number, p.invoice.client.clientId, p.invoice.client.name, p.invoice.project?.code, p.method, p.provider, p.providerRef, p.status, p.currency, minorToDecimal(p.amountMinor)]),
    );
  }
  await audit(admin.id, `export.${what}`, "export", what, { from: from.toISOString().slice(0, 10), to: sp.get("to") });
  const stamp = `${from.toISOString().slice(0, 10)}_to_${new Date(to.getTime() - 1).toISOString().slice(0, 10)}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="showbiz-${what}-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
