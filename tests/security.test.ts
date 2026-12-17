import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:net";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { hit, ipKey, LIMITS, sweepRateLimits } from "@/lib/security/rate-limit";
import { scanBytes, uploadProblem } from "@/lib/security/virus-scan";
import { sniff } from "@/lib/storage/filetypes";

const db = new PrismaClient();
const IP = `test-${Date.now()}`;

afterAll(async () => {
  await db.rateLimit.deleteMany({ where: { key: { contains: ipKey(IP) } } });
  await db.$disconnect();
});

describe("rate limiting", () => {
  it("allows up to the limit per window, then refuses with a wait time", async () => {
    const now = new Date("2026-12-17T10:05:00Z");
    const { max } = LIMITS.signin;
    for (let i = 0; i < max; i++) expect((await hit(db, "signin", IP, now)).ok).toBe(true);
    const over = await hit(db, "signin", IP, now);
    expect(over.ok).toBe(false);
    expect(over.retryAfterSec).toBeGreaterThan(0);
  });

  it("counts each action and each IP separately", async () => {
    const now = new Date("2026-12-17T10:05:00Z");
    expect((await hit(db, "twofa", IP, now)).ok).toBe(true); // different action
    expect((await hit(db, "signin", `${IP}-other`, now)).ok).toBe(true); // different IP
    await db.rateLimit.deleteMany({ where: { key: { contains: ipKey(`${IP}-other`) } } });
  });

  it("starts fresh in the next window", async () => {
    expect((await hit(db, "signin", IP, new Date("2026-12-17T10:20:01Z"))).ok).toBe(true);
  });

  it("never stores the raw IP", async () => {
    const rows = await db.rateLimit.findMany({ where: { key: { contains: ipKey(IP) } } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => !r.key.includes(IP))).toBe(true);
  });

  it("sweeps old windows", async () => {
    await hit(db, "proof", IP, new Date("2026-12-10T10:00:00Z"));
    await sweepRateLimits(db, new Date("2026-12-17T10:00:00Z"));
    expect(await db.rateLimit.count({ where: { key: `proof:${ipKey(IP)}` } })).toBe(0);
  });
});

// A tiny stand-in for ClamAV's clamd: reads an INSTREAM and answers like the real thing.
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
let clamd: Server;
let port = 0;
beforeAll(async () => {
  clamd = createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      const head = "zINSTREAM\0".length;
      let at = head, body = Buffer.alloc(0);
      while (buf.length >= at + 4) {
        const n = buf.readUInt32BE(at);
        if (n === 0) {
          sock.end(body.toString("latin1").includes("EICAR-STANDARD") ? "stream: Eicar-Test-Signature FOUND\0" : "stream: OK\0");
          return;
        }
        if (buf.length < at + 4 + n) return;
        body = Buffer.concat([body, buf.subarray(at + 4, at + 4 + n)]);
        at += 4 + n;
      }
    });
  });
  await new Promise<void>((r) => clamd.listen(0, "127.0.0.1", () => r()));
  port = (clamd.address() as { port: number }).port;
});
afterAll(() => clamd?.close());

describe("virus scanning (ClamAV)", () => {
  const cfg = () => ({ host: "127.0.0.1", port, timeoutMs: 3000 });

  it("passes a clean file, even a big one sent in chunks", async () => {
    expect(await scanBytes(new Uint8Array(300_000).fill(65), cfg())).toEqual({ ok: true, scanned: true });
  });

  it("blocks the EICAR test virus", async () => {
    const r = await scanBytes(new TextEncoder().encode(EICAR), cfg());
    expect(r).toMatchObject({ ok: false, reason: "infected", detail: "Eicar-Test-Signature" });
  });

  it("refuses uploads when the scanner is configured but down (fail closed)", async () => {
    const r = await scanBytes(new Uint8Array([1, 2, 3]), { host: "127.0.0.1", port: 1, timeoutMs: 1000 });
    expect(r).toMatchObject({ ok: false, reason: "unavailable" });
  });

  it("gives the uploader a friendly message", async () => {
    process.env.CLAMAV_HOST = "127.0.0.1";
    process.env.CLAMAV_PORT = String(port);
    try {
      expect(await uploadProblem(new TextEncoder().encode(EICAR), "invoice.pdf")).toMatch(/blocked by our virus check/);
      expect(await uploadProblem(new Uint8Array([1, 2, 3]), "ok.png")).toBeNull();
    } finally {
      delete process.env.CLAMAV_HOST;
      delete process.env.CLAMAV_PORT;
    }
  });

  it("is off (not blocking) when no scanner is configured", async () => {
    expect(await scanBytes(new Uint8Array([1]), null)).toEqual({ ok: true, scanned: false });
  });
});

describe("upload type checks", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  it("uses the real bytes, not the name", () => {
    expect(sniff(png, "photo.png")?.mime).toBe("image/png");
    expect(sniff(png, "photo.pdf")).toBeNull(); // name and content disagree
    expect(sniff(new TextEncoder().encode("<script>alert(1)</script>"), "x.png")).toBeNull();
    expect(sniff(new TextEncoder().encode("MZ\x90\x00"), "setup.exe")).toBeNull(); // programs never accepted
    expect(sniff(new TextEncoder().encode("<svg onload=alert(1)>"), "logo.svg")).toBeNull(); // SVG can carry scripts
  });
});

describe("security headers", () => {
  it("sets CSP, HSTS and friends in production", () => {
    const src = readFileSync("next.config.ts", "utf8");
    for (const h of ["Content-Security-Policy", "Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "frame-ancestors 'none'", "object-src 'none'"]) {
      expect(src).toContain(h);
    }
    expect(src).toContain("poweredByHeader: false");
  });
});

describe("no raw SQL built from strings", () => {
  it("never uses the unsafe raw query helpers", async () => {
    const { execSync } = await import("node:child_process");
    const hits = execSync("grep -rln 'queryRawUnsafe\\|executeRawUnsafe' src scripts || true").toString().trim();
    expect(hits).toBe("");
  });
});
