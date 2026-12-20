import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { scannerConfig } from "@/lib/security/virus-scan";
import { launchStatus } from "@/lib/launch-status";
import pkg from "../../../../package.json";

/**
 * For an uptime monitor (e.g. UptimeRobot's free plan): GET /api/health → 200 when the site and
 * database are fine, 503 when not. Details (queue backlog, failed jobs, config warnings) only with
 * Authorization: Bearer <CRON_SECRET>.
 */
function detailed(req: Request) {
  const s = process.env.CRON_SECRET;
  if (!s || s.length < 24) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${s}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  const started = Date.now();
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  let dbOk = false;
  try {
    await db.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {}
  if (!dbOk) return Response.json({ ok: false, db: "down" }, { status: 503, headers });
  if (!detailed(req)) return Response.json({ ok: true }, { headers });

  const now = new Date();
  const [late, failed, emailFailed] = await Promise.all([
    db.job.count({ where: { status: "PENDING", runAt: { lt: new Date(now.getTime() - 15 * 60_000) } } }),
    db.job.count({ where: { status: "FAILED" } }),
    db.emailOutbox.count({ where: { status: "FAILED", createdAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
  ]);
  const launch = await launchStatus(db, now);
  const warnings = [
    !process.env.RESEND_API_KEY && "Email is not sending (RESEND_API_KEY missing): messages are only logged.",
    !scannerConfig() && "Virus scanning is off (CLAMAV_HOST not set).",
    !process.env.PAYNOW_INTEGRATION_KEY && "Online payments are off (Paynow keys not set).",
    late > 0 && `${late} automation job(s) are over 15 minutes late: is the scheduler running?`,
    failed > 0 && `${failed} automation job(s) failed: see Admin → Automation.`,
    emailFailed > 0 && `${emailFailed} email(s) failed in the last 24 hours.`,
  ].filter(Boolean);
  return Response.json(
    { ok: true, version: pkg.version, mode: launch.mode, mvpReady: launch.mvpReady, launch: launch.checks.map((c) => `${c.state.toUpperCase()}: ${c.label}`), env: process.env.APP_ENV ?? process.env.NODE_ENV, db: "ok", ms: Date.now() - started, jobs: { late, failed }, emailFailed24h: emailFailed, warnings },
    { headers },
  );
}
