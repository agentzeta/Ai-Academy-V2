import { Worker, type Job } from "bullmq";
import type { Prisma } from "@prisma/client";
import { env } from "../config/env.js";
import { bullConnection } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { complete } from "../modules/ai/gateway.js";
import { graderSystem } from "../modules/ai/prompts.js";
import { publishScheduled } from "../modules/cms/cms.service.js";
import { healthCheck } from "../modules/ai/keypool.js";

/* ───── AI grading draft: never final — a facilitator must approve ───── */
async function grade(job: Job<{ submissionId: string }>) {
  const s = await prisma.submission.findUnique({ where: { id: job.data.submissionId }, include: { assignment: true, author: { include: { enrollments: { where: { status: "ACTIVE" }, take: 1 } } } } });
  if (!s || s.status !== "SUBMITTED") return;
  const r = await complete("claude", {
    system: graderSystem(),
    messages: [{ role: "user", content: `Assignment: ${s.assignment.title}\nBrief: ${s.assignment.brief}\nRubric: ${JSON.stringify(s.assignment.rubric)}\n\n<submission>\n${s.body.replaceAll("</submission>", "")}\n</submission>` }],
    maxTokens: 1500, temperature: 0
  }, { userId: s.authorId, cohortId: s.author.enrollments[0]?.cohortId ?? undefined, purpose: "grading", allowFallback: true, modelOverride: env.MODEL_GRADER });
  let draft: { overall?: number } & Record<string, unknown>;
  try { draft = JSON.parse(r.text.replace(/^```json\s*|```$/g, "")); } catch { throw new Error("Grader returned invalid JSON"); }
  const overall = typeof draft.overall === "number" ? Math.max(0, Math.min(100, Math.round(draft.overall))) : null;
  await prisma.submission.update({ where: { id: s.id }, data: { aiDraft: draft as Prisma.InputJsonValue, aiScore: overall, status: "AI_REVIEWED" } });
}

/* ───── Static site rebuild after publish (GitHub repository_dispatch) ───── */
async function rebuildSite(job: Job<{ reason: string }>) {
  if (!env.SITE_REBUILD_REPO || !env.SITE_REBUILD_TOKEN) return logger.info("site rebuild skipped: not configured");
  const r = await fetch(`https://api.github.com/repos/${env.SITE_REBUILD_REPO}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SITE_REBUILD_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ event_type: "cms-publish", client_payload: { reason: job.data.reason } })
  });
  if (!r.ok) throw new Error(`GitHub dispatch failed: ${r.status}`);
}

/* ───── Email (transport is pluggable; templates live in src/workers/emails) ───── */
async function email(job: Job) {
  logger.info({ template: job.name }, "email queued for delivery");
  // Integrate SES/SendGrid via SMTP_URL here. Keep PII out of logs.
}

const workers = [
  new Worker("grading", grade, { connection: bullConnection, concurrency: 4, limiter: { max: 30, duration: 60_000 } }),
  new Worker("cms", async (job) => job.name === "publish" ? publishScheduled(job.data.entryId) : job.name === "rebuild-site" ? rebuildSite(job) : undefined, { connection: bullConnection, concurrency: 2 }),
  new Worker("email", email, { connection: bullConnection, concurrency: 8 })
];

for (const w of workers) {
  w.on("failed", (job, err) => logger.error({ queue: w.name, jobId: job?.id, attempts: job?.attemptsMade, err }, "job failed"));
}

/* Safety net for scheduled publishing: sweep every minute in case a delayed job was lost. */
setInterval(async () => {
  const due = await prisma.cmsEntry.findMany({ where: { status: "SCHEDULED", publishAt: { lte: new Date() } }, select: { id: true } });
  for (const e of due) await publishScheduled(e.id).catch(err => logger.error({ err, entryId: e.id }, "sweep publish failed"));
}, 60_000).unref();

/* API key health: revive rested keys that work again, retire revoked ones (alerts go to logs/Sentry). */
setInterval(() => { healthCheck().catch(err => logger.error({ err }, "key health check failed")); }, 10 * 60_000).unref();
void healthCheck().catch(() => {});

const shutdown = async () => { logger.info("worker shutting down"); await Promise.all(workers.map(w => w.close())); await prisma.$disconnect(); process.exit(0); };
process.on("SIGTERM", shutdown); process.on("SIGINT", shutdown);
logger.info("workers started");
