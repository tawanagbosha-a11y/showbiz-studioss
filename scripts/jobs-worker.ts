/**
 * Long-running automation worker for a server you control (VPS, Railway, Render…):
 *   npm run jobs:work            run forever, one tick every 30 seconds
 *   npm run jobs:work -- --once  one tick, then exit (handy from a plain cron line)
 */
import { PrismaClient } from "@prisma/client";
import { tick } from "../src/lib/automation/tick";

const db = new PrismaClient();
const once = process.argv.includes("--once");
const EVERY_MS = 30_000;
let stopping = false;
process.on("SIGINT", () => (stopping = true));
process.on("SIGTERM", () => (stopping = true));

async function main() {
  do {
    try {
      const r = await tick(db);
      if (r.ran || r.quotesExpired || r.invoicesOverdue) console.log(new Date().toISOString(), JSON.stringify(r));
    } catch (e) {
      console.error("[worker] tick failed", e);
    }
    if (!once && !stopping) await new Promise((r) => setTimeout(r, EVERY_MS));
  } while (!once && !stopping);
  await db.$disconnect();
}
main();
