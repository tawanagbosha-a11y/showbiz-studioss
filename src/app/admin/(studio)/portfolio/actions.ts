"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { uploadProblem } from "@/lib/security/virus-scan";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { putObject } from "@/lib/storage";
import { isInlineImage, MAX_UPLOAD_BYTES, sniff } from "@/lib/storage/filetypes";

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 60);

const schema = z.object({
  id: z.string().optional().transform((v) => v || null),
  title: z.string().trim().min(3, "Title is too short").max(120),
  slug: z.string().trim().max(60).optional().default(""),
  clientName: z.string().trim().min(2, "Who was it for? (as the client wants to be named)").max(120),
  industry: z.enum(["SPORTS", "FASHION", "CORPORATE", "OTHER"]),
  summary: z.string().trim().min(10, "Add a one-line summary").max(400),
  coverAlt: z.string().trim().max(200).optional().default(""),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function savePortfolioItem(_: AdminResult, f: FormData): Promise<AdminResult> {
  const isNew = !f.get("id");
  return adminAction(isNew ? "portfolio.created" : "portfolio.updated", "portfolio", async () => {
    const d = schema.parse(Object.fromEntries(f));
    const approved = f.get("clientApproved") === "on";
    const published = f.get("published") === "on";
    if (published && !approved) throw new AdminError("Only publish work the client has approved in writing. Tick the approval box first.");
    const services = f.getAll("services").map(String).filter(Boolean);
    const slug = slugify(d.slug || d.title);
    if (!slug) throw new AdminError("Add a title.");
    const clash = await db.portfolioItem.findFirst({ where: { slug, ...(d.id ? { NOT: { id: d.id } } : {}) } });
    if (clash) throw new AdminError("Another item already uses that web address (slug). Change the title or slug.");

    const prev = d.id ? await db.portfolioItem.findFirst({ where: { id: d.id, deletedAt: null } }) : null;
    if (d.id && !prev) throw new AdminError("Item not found.");
    const cover = f.get("cover");
    const hasCover = (cover instanceof File && cover.size > 0) || !!prev?.coverImageKey;
    if (published && hasCover && !d.coverAlt) throw new AdminError("Describe the cover image (alt text) before publishing.");

    let coverImageKey: string | undefined;
    if (cover instanceof File && cover.size > 0) {
      if (cover.size > MAX_UPLOAD_BYTES) throw new AdminError("Cover image is over 20 MB.");
      const bytes = new Uint8Array(await cover.arrayBuffer());
      const kind = sniff(bytes, cover.name);
      if (!kind || !isInlineImage(kind.mime)) throw new AdminError("Cover must be a JPG, PNG, WebP or GIF image.");
      const virus = await uploadProblem(bytes, cover.name);
      if (virus) throw new AdminError(virus);
      coverImageKey = `portfolio/${slug}-${randomBytes(6).toString("hex")}.${kind.exts[0]}`;
      await putObject(coverImageKey, bytes);
    }
    const data = {
      title: d.title, slug, clientName: d.clientName, industry: d.industry, summary: d.summary, services,
      coverAlt: d.coverAlt || null, sortOrder: d.sortOrder, published,
      clientApprovedAt: approved ? prev?.clientApprovedAt ?? new Date() : null,
      ...(coverImageKey ? { coverImageKey } : {}),
    };
    const item = prev ? await db.portfolioItem.update({ where: { id: prev.id }, data }) : await db.portfolioItem.create({ data });
    return { id: item.id, message: `${published ? "Saved and published" : "Saved (not published)"}.`, tags: ["portfolio"], meta: { slug, published, approved } };
  });
}

export async function deletePortfolioItem(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("portfolio.deleted", "portfolio", async () => {
    const id = z.string().min(1).parse(f.get("id"));
    const item = await db.portfolioItem.update({ where: { id }, data: { deletedAt: new Date(), published: false } });
    return { id, message: `Removed "${item.title}".`, tags: ["portfolio"], meta: { slug: item.slug } };
  });
}
