/* Background job logic, shared by both runners:
   - Trigger.dev tasks (src/trigger/*), used when TRIGGER_SECRET_KEY is set
   - BullMQ workers (src/workers/index.ts), used for local Docker development
   Handlers must be safe to retry: both runners retry on throw. */
import type { Prisma } from "@prisma/client";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { complete } from "../modules/ai/gateway.js";
import { graderSystem } from "../modules/ai/prompts.js";
import { publishScheduled } from "../modules/cms/cms.service.js";
import { healthCheck } from "../modules/ai/keypool.js";

export type EmailTemplate =
  | "feedback-ready"
  | "intro-requested"
  | "wellbeing-checkin"
  | "lead-received"
  | "payment-receipt"
  | "payment-retry"
  | "trial-ending"
  | "data-export";

/* ───── AI grading draft: never final — a facilitator must approve ───── */
export async function gradeSubmission(submissionId: string) {
  const s = await prisma.submission.findUnique({ where: { id: submissionId }, include: { assignment: true, author: { include: { enrollments: { where: { status: "ACTIVE" }, take: 1 } } } } });
  if (!s || s.status !== "SUBMITTED") return { skipped: true as const };
  const r = await complete("claude", {
    system: graderSystem(),
    messages: [{ role: "user", content: `Assignment: ${s.assignment.title}\nBrief: ${s.assignment.brief}\nRubric: ${JSON.stringify(s.assignment.rubric)}\n\n<submission>\n${s.body.replaceAll("</submission>", "")}\n</submission>` }],
    maxTokens: 1500, temperature: 0
  }, { userId: s.authorId, cohortId: s.author.enrollments[0]?.cohortId ?? undefined, purpose: "grading", allowFallback: true, modelOverride: env.MODEL_GRADER });
  let draft: { overall?: number } & Record<string, unknown>;
  try { draft = JSON.parse(r.text.replace(/^```json\s*|```$/g, "")); } catch { throw new Error("Grader returned invalid JSON"); }
  const overall = typeof draft.overall === "number" ? Math.max(0, Math.min(100, Math.round(draft.overall))) : null;
  await prisma.submission.update({ where: { id: s.id }, data: { aiDraft: draft as Prisma.InputJsonValue, aiScore: overall, status: "AI_REVIEWED" } });
  return { skipped: false as const, aiScore: overall };
}

/* ───── Scheduled CMS publish ───── */
export async function publishCmsEntry(entryId: string) {
  return { published: await publishScheduled(entryId) };
}

/* Safety net: publish anything whose time has passed, in case a delayed job was lost. */
export async function sweepScheduledCms() {
  const due = await prisma.cmsEntry.findMany({ where: { status: "SCHEDULED", publishAt: { lte: new Date() } }, select: { id: true } });
  let published = 0;
  for (const e of due) {
    try { if (await publishScheduled(e.id)) published++; }
    catch (err) { logger.error({ err, entryId: e.id }, "sweep publish failed"); }
  }
  return { due: due.length, published };
}

/* ───── Static site rebuild after publish (GitHub repository_dispatch) ───── */
export async function rebuildSite(reason: string) {
  if (!env.SITE_REBUILD_REPO || !env.SITE_REBUILD_TOKEN) {
    logger.info("site rebuild skipped: not configured");
    return { dispatched: false };
  }
  const r = await fetch(`https://api.github.com/repos/${env.SITE_REBUILD_REPO}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SITE_REBUILD_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ event_type: "cms-publish", client_payload: { reason } })
  });
  if (!r.ok) throw new Error(`GitHub dispatch failed: ${r.status}`);
  return { dispatched: true };
}

/* ───── Email (transport is pluggable) ───── */
export async function sendEmail(template: EmailTemplate, data: Record<string, unknown>) {
  logger.info({ template, refs: Object.keys(data) }, "email queued for delivery");
  // Integrate SES/SendGrid via SMTP_URL here. Keep PII out of logs.
  return { template, delivered: false };
}

/* ───── AI key pool health: revive rested keys, retire revoked ones ───── */
export async function checkAiKeys() {
  await healthCheck();
  return { ok: true };
}
