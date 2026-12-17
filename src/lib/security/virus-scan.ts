import { connect } from "node:net";

/**
 * Virus scanning for uploads with ClamAV (free, open source), talking to its clamd daemon over TCP.
 *   CLAMAV_HOST / CLAMAV_PORT set  → every upload is scanned; if clamd can't be reached the upload
 *                                    is refused (fail closed), so nothing unscanned slips in.
 *   not set                        → scanning is off (fine for local development; see README for launch).
 */
export type ScanResult = { ok: true; scanned: boolean } | { ok: false; reason: "infected" | "unavailable"; detail: string };

const CHUNK = 64 * 1024;

export function scannerConfig() {
  const host = process.env.CLAMAV_HOST?.trim();
  return host ? { host, port: Number(process.env.CLAMAV_PORT || 3310), timeoutMs: Number(process.env.CLAMAV_TIMEOUT_MS || 30_000) } : null;
}

/** Streams the bytes to clamd with INSTREAM and reads its verdict. */
export function scanBytes(bytes: Uint8Array, cfg = scannerConfig()): Promise<ScanResult> {
  if (!cfg) return Promise.resolve({ ok: true, scanned: false });
  return new Promise((resolve) => {
    let reply = "";
    let settled = false;
    const done = (r: ScanResult) => { if (!settled) { settled = true; sock.destroy(); resolve(r); } };
    const sock = connect(cfg.port, cfg.host, () => {
      sock.write("zINSTREAM\0");
      for (let i = 0; i < bytes.length; i += CHUNK) {
        const part = bytes.subarray(i, i + CHUNK);
        const len = Buffer.alloc(4);
        len.writeUInt32BE(part.length);
        sock.write(len);
        sock.write(part);
      }
      sock.write(Buffer.alloc(4)); // zero-length chunk = end of stream
    });
    sock.setTimeout(cfg.timeoutMs, () => done({ ok: false, reason: "unavailable", detail: "timeout" }));
    sock.on("data", (d) => { reply += d.toString("utf8"); if (reply.includes("\0") || reply.includes("\n")) finish(); });
    sock.on("end", () => finish());
    sock.on("error", (e) => done({ ok: false, reason: "unavailable", detail: e.message }));
    function finish() {
      const text = reply.replace(/\0/g, "").trim();
      if (/:\s*OK$/.test(text)) done({ ok: true, scanned: true });
      else if (/FOUND$/.test(text)) done({ ok: false, reason: "infected", detail: text.replace(/^stream:\s*/, "").replace(/\s*FOUND$/, "") });
      else done({ ok: false, reason: "unavailable", detail: text || "no reply" });
    }
  });
}

/** Friendly message for the person uploading, or null when the file is clean. Logs every refusal. */
export async function uploadProblem(bytes: Uint8Array, filename: string): Promise<string | null> {
  const r = await scanBytes(bytes);
  if (r.ok) return null;
  console.warn(`[virus-scan] refused "${filename}": ${r.reason} (${r.detail})`);
  return r.reason === "infected"
    ? `"${filename}" was blocked by our virus check. Please send a clean copy.`
    : "We couldn't safety-check that file just now. Please try again in a few minutes.";
}
