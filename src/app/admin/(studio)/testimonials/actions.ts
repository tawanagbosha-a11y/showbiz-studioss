"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";

/** Feature or unfeature a review on the website. Only reviews the client agreed to publish can be featured. */
export async function setFeatured(_: AdminResult, f: FormData): Promise<AdminResult> {
  const feature = f.get("feature") === "1";
  return adminAction(feature ? "testimonial.featured" : "testimonial.unfeatured", "review", async () => {
    const id = z.string().min(1).parse(f.get("id"));
    const r = await db.review.findFirst({ where: { id, deletedAt: null } });
    if (!r) throw new AdminError("Review not found.");
    if (feature && !r.approvedForPublicAt) throw new AdminError("This client didn't agree to publishing, so it stays private.");
    if (feature && (!r.body || r.body.trim().length < 10)) throw new AdminError("There's no written comment to show, only a star rating.");
    await db.review.update({ where: { id }, data: { featuredAt: feature ? new Date() : null } });
    return { id, message: feature ? "Now on the website." : "Removed from the website.", tags: ["testimonials"] };
  });
}
