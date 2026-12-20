// End-to-end: a visitor becomes a paying client, on a phone-sized screen, against the real app
// and a mock Paynow. Every step asserts; the first failure stops the run with a clear message.
// Run it with: npm run e2e   (see e2e/run.sh for what it starts)
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const B = process.env.E2E_BASE || "http://localhost:3100";
const LOG = process.env.E2E_LOG || "e2e/.server.log";
const SHOTS = process.env.E2E_SHOTS || "e2e/.shots";
const EMAIL = process.env.E2E_EMAIL || "rudo-e2e@example.com";
const SETUP = process.argv[2]?.replace(/^https?:\/\/[^/]+/, B);
fs.mkdirSync(SHOTS, { recursive: true });
// E2E_TOUR=1 also saves a screenshot of every step to e2e/.shots/tour (a visual walkthrough)
const TOUR = process.env.E2E_TOUR === "1";
let shotNo = 0;
async function snap(p, name, full = true) {
  if (!TOUR) return;
  fs.mkdirSync(`${SHOTS}/tour`, { recursive: true });
  await p.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await p.screenshot({ path: `${SHOTS}/tour/${String(++shotNo).padStart(2, "0")}-${name}.jpg`, fullPage: full, type: "jpeg", quality: 72 });
}

let step = "start";
const ok = (cond, msg) => { if (!cond) throw new Error(`[${step}] ${msg}`); console.log(`  ✓ ${msg}`); };
const section = (s) => { step = s; console.log(`\n${s}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 25000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(300); }
  throw new Error(`[${step}] timed out waiting for: ${what}`);
}
const hydrated = (p) => p.waitForFunction(() => [...document.querySelectorAll("button,input")].some((b) => Object.keys(b).some((k) => k.startsWith("__react"))));
const serverLog = () => fs.readFileSync(LOG, "utf8");
const mails = (to) => (serverLog().match(new RegExp(`\\[email:dev\\] to=${to.replace(/[.+]/g, "\\$&")} subject="[^"]+"`, "g")) || []).map((m) => m.split("subject=")[1]);
const linkIn = (afterSubject, re) => { const l = serverLog(); return l.slice(l.lastIndexOf(afterSubject)).match(re)?.[0]?.replace(/^https?:\/\/[^/]+/, B); };
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
function totp(secret, t = Date.now()) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, v = 0; const o = [];
  for (const ch of secret.replace(/\s/g, "")) { v = (v << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } }
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac("sha1", Buffer.from(o)).update(c).digest(); const off = h[h.length - 1] & 15;
  return String((((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % 1e6).padStart(6, "0");
}
async function adminSubmit(p, scope, button, expect) {
  const seq = Number(await p.getAttribute("#admin-toast", "data-seq"));
  await scope.locator(`button:has-text("${button}")`).first().click();
  await p.waitForFunction((s) => Number(document.querySelector("#admin-toast").dataset.seq) > s, seq, { timeout: 20000 });
  await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  const t = await p.getAttribute("#admin-toast", "data-last");
  if (expect && !new RegExp(expect).test(t)) throw new Error(`[${step}] expected /${expect}/, got "${t}"`);
  return t;
}
/** Accessibility: no serious or critical WCAG 2.1 AA problems on this page. */
async function a11y(p, name) {
  // After a client-side navigation the <title> is set a moment later: don't audit mid-update
  await p.waitForFunction(() => document.title.length > 0, null, { timeout: 5000 }).catch(() => {});
  const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => ["serious", "critical"].includes(v.impact));
  if (bad.length) console.log(bad.map((v) => `    ${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`).join("\n"));
  ok(bad.length === 0, `accessibility (axe, WCAG AA): ${name} has no serious issues`);
}
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

let browser;
(async () => {
  if (!SETUP) throw new Error("Pass the admin setup link (npm run admin:create prints it). e2e/run.sh does this for you.");
  browser = await chromium.launch();
  const errors = [];
  const phone = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: "en-ZW", acceptDownloads: true, deviceScaleFactor: TOUR ? 2 : 1 });
  const c = await phone.newPage();
  c.on("pageerror", (e) => errors.push(e.message));

  section("1. Visitor: home → quote wizard → instant quote");
  await c.goto(B + "/", { waitUntil: "networkidle" });
  ok(await overflow(c) <= 0, "home fits a 360px phone");
  await a11y(c, "home");
  await snap(c, "home");
  await c.click('main a:has-text("Get a quote")');
  await c.waitForURL(/\/quote/);
  await c.waitForFunction(() => { const i = document.querySelector("input[type=checkbox]"); return i && Object.keys(i).some((k) => k.startsWith("__react")); });
  await a11y(c, "quote wizard");
  await c.click('label:has-text("Sports")');
  await snap(c, "quote-step1", false);
  await c.getByRole("button", { name: "Next", exact: true }).click();
  await c.check('label:has-text("Logo") input');
  await c.waitForSelector("aside >> text=$500");
  ok(true, "logo design priced at $500 from the rates config");
  await snap(c, "quote-logo-500");
  await c.getByRole("button", { name: "Next", exact: true }).click();
  await c.waitForSelector("text=Step 3 of 4");
  await c.getByRole("button", { name: "Next", exact: true }).click();
  await c.waitForSelector("input[name=name]", { state: "visible" });
  await c.fill("input[name=name]", "Rudo Moyo"); await c.fill("input[name=email]", EMAIL);
  await c.fill("input[name=phone]", "077 111 1111"); await c.fill("input[name=city]", "Harare");
  await c.check("input[name=consent]");
  await snap(c, "quote-details");
  await c.click('button:has-text("Get my quote")');
  await c.waitForURL(/\/quote\/[A-Za-z0-9_-]{20,}/);
  ok(/\$500/.test(await c.textContent("main")), "quote page shows $500");
  await a11y(c, "quote page");
  await snap(c, "quote-ready");

  section("2. Accept → client ID, project, deposit invoice, portal");
  await c.check("input[name=agree]"); await c.click('button:has-text("Accept quote")');
  await c.waitForSelector("text=/SBZ-\\d{4}-\\d{4}/");
  await snap(c, "quote-accepted");
  const q = await db.quote.findFirst({ where: { enquiry: { email: EMAIL } }, orderBy: { createdAt: "desc" } });
  await until(async () => (await db.job.findUnique({ where: { dedupeKey: `quote.accepted:${q.id}` } }))?.status === "DONE", "project + deposit invoice job");
  const project = await db.project.findUnique({ where: { quoteId: q.id }, include: { invoices: true } });
  const dep = project.invoices.find((i) => i.type === "DEPOSIT");
  ok(dep && dep.amountMinor === 25000 && dep.status === "SENT", `deposit ${dep?.number} is 50% = $250 and sent`);
  ok(!!linkIn(`subject="Invoice ${dep.number}`, /https?:\/\/\S+\/portal\/pay\/\S+/), "invoice email links to the pay page");
  const verify = linkIn(`[email:dev] to=${EMAIL} subject="Welcome`, /https?:\/\/\S+\/portal\/verify\?token=[A-Za-z0-9_-]+/);
  ok(!!verify, "welcome email has a portal link");
  await c.goto(verify); await c.click('button:has-text("Continue to my portal")'); await c.waitForURL(B + "/portal");
  await a11y(c, "portal dashboard");
  await snap(c, "portal");

  section("3. Deposit by EcoCash (mock Paynow)");
  await c.goto(B + "/portal/billing"); await a11y(c, "portal billing");
  await snap(c, "billing");
  await c.click(`a[href="/portal/pay/${dep.number}"]`);
  await c.waitForSelector("#pay-mobile"); await hydrated(c);
  ok(await overflow(c) <= 0, "pay page fits a 360px phone");
  await a11y(c, "pay page");
  await c.screenshot({ path: `${SHOTS}/pay-phone.png`, fullPage: true });
  await snap(c, "pay-deposit");
  await c.click('button:has-text("Pay $")'); await c.waitForURL(/\/portal\/pay\/status\//);
  await c.waitForSelector("text=Payment received", { timeout: 30000 });
  await snap(c, "deposit-paid");
  const pay1 = await db.payment.findFirst({ where: { invoiceId: dep.id, status: "SUCCEEDED" } });
  ok(pay1 && pay1.feeMinor === 642 && pay1.receiptNumber, `paid $250 + $6.42 fee, receipt ${pay1?.receiptNumber}`);
  const [dl] = await Promise.all([c.waitForEvent("download"), c.click('a:has-text("Download receipt")')]);
  const pdf = `${SHOTS}/receipt.pdf`; await dl.saveAs(pdf);
  ok(fs.readFileSync(pdf).subarray(0, 5).toString() === "%PDF-", "receipt PDF downloads");
  ok((await db.project.findUnique({ where: { id: project.id } })).status === "DEPOSIT_PAID", "project moves to DEPOSIT_PAID");
  await until(() => mails(EMAIL).some((m) => m.includes("Payment received")), "receipt email");
  ok(true, "client got the receipt email");

  section("4. Studio: sign in with 2FA, deliver → final invoice");
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const a = await desk.newPage(); a.on("pageerror", (e) => errors.push(e.message));
  await a.goto(SETUP); await hydrated(a);
  await a.fill("input[name=password]", "blue on blue studio 2026!"); await a.fill("input[name=confirm]", "blue on blue studio 2026!");
  await a.click("button[type=submit]");
  await a.waitForSelector("p.font-mono");
  await snap(a, "admin-2fa-setup", false);
  const secret = (await a.locator("p.font-mono").textContent()).replace(/\s/g, "");
  await a.fill("input[name=code]", totp(secret)); await a.click('button:has-text("Confirm")');
  await a.waitForSelector("text=Save these backup codes");
  await a.goto(B + "/admin"); await a11y(a, "admin dashboard");
  await snap(a, "admin-dashboard");
  await a.goto(B + `/admin/projects/${project.code}`); await hydrated(a);
  const upd = a.locator("form:has(input[name=title])");
  await upd.locator("select[name=status]").selectOption("DELIVERED");
  await adminSubmit(a, upd, "Save", "Saved");
  const bal = await until(() => db.invoice.findFirst({ where: { projectId: project.id, type: "BALANCE", status: "SENT" } }), "final invoice");
  ok(bal.amountMinor === 25000, `final invoice ${bal.number} for $250 sent`);
  await a.reload(); await snap(a, "admin-project-delivered");

  section("5. Client sends proof of a $100 bank transfer; studio approves");
  await c.goto(B + `/portal/pay/${bal.number}`); await hydrated(c);
  const pf = c.locator("form:has(input[name=proof])");
  await pf.locator("input[name=amount]").fill("100"); await pf.locator("input[name=reference]").fill("CBZ-778812");
  await pf.locator("input[name=proof]").setInputFiles({ name: "transfer.png", mimeType: "image/png", buffer: PNG });
  await pf.locator('button:has-text("Send proof")').click();
  await c.waitForSelector("form:has(input[name=proof]) [role=status]");
  await snap(c, "proof-sent");
  await a.goto(B + "/admin/invoices"); await hydrated(a);
  ok(await a.locator("text=Proof of payment to check").count() > 0, "studio sees the proof to check");
  await a11y(a, "admin invoices");
  await snap(a, "admin-proof-to-check");
  await adminSubmit(a, a.locator('li:has(a:has-text("View proof"))').first(), "Approve", "Approved");
  await until(() => mails(EMAIL).filter((m) => m.includes("Payment received")).length >= 2, "second receipt");
  ok(true, "approved proof → receipt emailed");

  section("6. Client pays the rest by card on Paynow's page");
  await c.goto(B + `/portal/pay/${bal.number}`); await hydrated(c);
  ok(/Pay \$150/.test(await c.textContent("h1")), "$150 left to pay");
  await snap(c, "balance-150-left");
  await c.click('button:has-text("by card")');
  await c.waitForURL(/\/payment\/g\d+/);
  await c.click('button:has-text("Pay now")');
  await c.waitForURL(/\/portal\/pay\/status\//); await c.waitForSelector("text=Payment received", { timeout: 30000 });
  ok((await db.invoice.findUnique({ where: { id: bal.id } })).status === "PAID", "final invoice PAID");
  ok((await db.project.findUnique({ where: { id: project.id } })).status === "PAID", "project PAID: files unlocked");
  await snap(c, "balance-paid");
  await c.goto(B + "/portal/billing");
  await snap(c, "billing-history");
  ok(await c.locator('a:has-text("Receipt")').count() === 3, "3 receipts in billing history");

  section("7. Security spot checks");
  const r = await (await browser.newContext()).request.get(B + `/portal/receipts/${pay1.receiptNumber}/pdf`);
  ok(r.status() === 404, "signed-out visitor can't open a receipt");
  const forged = await a.request.post(B + "/api/payments/paynow/result", { headers: { "Content-Type": "application/x-www-form-urlencoded" }, data: `reference=${encodeURIComponent(bal.number + "/x")}&amount=1.00&status=Paid&hash=DEADBEEF` });
  ok(forged.status() === 400, "forged payment webhook refused");
  const h = (await c.request.get(B + "/")).headers();
  ok(h["x-content-type-options"] === "nosniff" && !!h["referrer-policy"], "security headers present");
  if (process.env.NODE_ENV !== "development") ok(!!h["content-security-policy"], "Content-Security-Policy set");
  const health = await c.request.get(B + "/api/health");
  ok(health.status() === 200 && (await health.json()).ok === true, "/api/health is OK");

  section("8. No browser errors");
  ok(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
  await browser.close();
  console.log("\nE2E PASSED: visitor → quote → client → deposit (EcoCash) → delivered → proof + card → paid");
})()
  .catch((e) => { console.error(`\nE2E FAILED ${e.message}`); process.exitCode = 1; })
  .finally(async () => { await browser?.close().catch(() => {}); await db.$disconnect(); });
