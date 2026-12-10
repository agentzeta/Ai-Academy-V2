/* BullMQ worker for local Docker development.
   In production, set TRIGGER_SECRET_KEY and the same jobs run on Trigger.dev (src/trigger/*); this process then idles.
   Job logic lives in src/jobs/handlers.ts and is shared by both runners. */
import { Worker, type Job } from "bullmq";
import { env } from "../config/env.js";
import { bullConnection } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { checkAiKeys, gradeSubmission, publishCmsEntry, rebuildSite, sendEmail, sweepScheduledCms, type EmailTemplate } from "../jobs/handlers.js";

if (env.TRIGGER_SECRET_KEY) {
  logger.info("TRIGGER_SECRET_KEY is set: background jobs run on Trigger.dev, so this BullMQ worker is idle");
  // Stay alive so process supervisors (docker compose, ECS) don't restart-loop.
  setInterval(() => {}, 1 << 30);
  process.on("SIGTERM", () => process.exit(0)); process.on("SIGINT", () => process.exit(0));
} else {
  const workers = [
    new Worker("grading", (job: Job<{ submissionId: string }>) => gradeSubmission(job.data.submissionId), { connection: bullConnection, concurrency: 4, limiter: { max: 30, duration: 60_000 } }),
    new Worker("cms", async (job) => job.name === "publish" ? publishCmsEntry(job.data.entryId) : job.name === "rebuild-site" ? rebuildSite(job.data.reason) : undefined, { connection: bullConnection, concurrency: 2 }),
    new Worker("email", (job) => sendEmail(job.name as EmailTemplate, job.data), { connection: bullConnection, concurrency: 8 })
  ];

  for (const w of workers) {
    w.on("failed", (job, err) => logger.error({ queue: w.name, jobId: job?.id, attempts: job?.attemptsMade, err }, "job failed"));
  }

  /* Safety net for scheduled publishing: sweep every minute in case a delayed job was lost. */
  setInterval(() => { sweepScheduledCms().catch(err => logger.error({ err }, "cms sweep failed")); }, 60_000).unref();

  /* API key health: revive rested keys that work again, retire revoked ones (alerts go to logs/Sentry). */
  setInterval(() => { checkAiKeys().catch(err => logger.error({ err }, "key health check failed")); }, 10 * 60_000).unref();
  void checkAiKeys().catch(() => {});

  const shutdown = async () => { logger.info("worker shutting down"); await Promise.all(workers.map(w => w.close())); await prisma.$disconnect(); process.exit(0); };
  process.on("SIGTERM", shutdown); process.on("SIGINT", shutdown);
  logger.info("workers started");
}
