import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

/**
 * Private file storage. Files are never served directly: every download goes
 * through a route that checks who is asking.
 *
 * Driver "local" (default) keeps files in STORAGE_DIR (default ./storage, git-ignored).
 * A cloud driver (S3 / Cloudflare R2 / etc.) can be added behind the same three
 * functions when hosting is chosen. That costs money, so it needs the owner's go-ahead.
 */
// Uploaded files are runtime data, not code: tell the bundler not to trace them.
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || "storage");

function resolveKey(key: string) {
  if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes("..")) throw new Error("Bad storage key");
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Bad storage key");
  return full;
}

export async function putObject(key: string, data: Uint8Array) {
  const full = resolveKey(key);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ full, data, { flag: "wx" }); // never overwrite
}

export async function getObjectStream(key: string): Promise<{ stream: ReadableStream; size: number } | null> {
  const full = resolveKey(key);
  try {
    const s = await stat(/*turbopackIgnore: true*/ full);
    return { stream: Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ full)) as ReadableStream, size: s.size };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  await rm(/*turbopackIgnore: true*/ resolveKey(key), { force: true });
}
