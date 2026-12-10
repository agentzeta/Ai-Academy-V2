/* One place the API starts background work.
   With TRIGGER_SECRET_KEY set, jobs run on Trigger.dev (src/trigger/*).
   Without it, they go to the BullMQ queues served by `npm run worker` (local Docker development). */
import { tasks } from "@trigger.dev/sdk";
import { env } from "../config/env.js";
import type { EmailTemplate } from "./handlers.js";
import type { gradeSubmissionTask } from "../trigger/grading.js";
import type { publishCmsEntryTask, rebuildSiteTask } from "../trigger/cms.js";
import type { sendEmailTask } from "../trigger/email.js";

export const usingTrigger = Boolean(env.TRIGGER_SECRET_KEY);

/* Loaded only in BullMQ mode, so Trigger.dev deployments never open queue connections. */
const bull = () => import("../workers/queues.js").then(m => m.queues);

export const jobs = {
  async gradeSubmission(submissionId: string) {
    if (usingTrigger) return void await tasks.trigger<typeof gradeSubmissionTask>("grade-submission", { submissionId }, { idempotencyKey: `grade:${submissionId}` });
    await (await bull()).grading.add("ai-draft", { submissionId }, { jobId: `grade:${submissionId}` });
  },

  async publishCmsEntryAt(entryId: string, publishAt: Date) {
    const key = `publish:${entryId}:${publishAt.getTime()}`;
    if (usingTrigger) return void await tasks.trigger<typeof publishCmsEntryTask>("cms-publish-entry", { entryId }, { delay: publishAt, idempotencyKey: key });
    await (await bull()).cms.add("publish", { entryId }, { delay: Math.max(0, publishAt.getTime() - Date.now()), jobId: key, attempts: 5, backoff: { type: "exponential", delay: 30_000 } });
  },

  /* Debounced: a burst of publishes within 15 seconds causes one rebuild. */
  async rebuildSite(reason: string) {
    if (usingTrigger) return void await tasks.trigger<typeof rebuildSiteTask>("cms-rebuild-site", { reason }, { debounce: { key: "rebuild", delay: "15s", mode: "trailing" } });
    await (await bull()).cms.add("rebuild-site", { reason }, { jobId: "rebuild", removeOnComplete: true, delay: 15_000 });
  },

  async email(template: EmailTemplate, data: Record<string, unknown>, opts: { delayMs?: number } = {}) {
    if (usingTrigger) return void await tasks.trigger<typeof sendEmailTask>("send-email", { template, data }, opts.delayMs ? { delay: new Date(Date.now() + opts.delayMs) } : undefined);
    await (await bull()).email.add(template, data, { ...(opts.delayMs ? { delay: opts.delayMs } : {}), ...(template === "wellbeing-checkin" ? { removeOnComplete: true } : {}) });
  }
};
