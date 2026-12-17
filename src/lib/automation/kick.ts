import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { HANDLERS } from "./handlers";
import { runDueJobs } from "./queue";

/**
 * Runs jobs that are due right now, after the response has gone to the browser,
 * so an auto-reply goes out within seconds without slowing the page.
 * Delayed jobs (reminders, digests) are picked up by the cron route or the worker.
 */
export function kickJobs() {
  after(async () => {
    try {
      await runDueJobs(db, HANDLERS, { limit: 10 });
    } catch (e) {
      console.error("[jobs] kick failed", e);
    }
  });
}
