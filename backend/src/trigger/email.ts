import { schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";
import type { EmailTemplate } from "../jobs/handlers.js";

const templates = ["feedback-ready", "intro-requested", "wellbeing-checkin", "lead-received", "payment-receipt", "payment-retry", "trial-ending", "data-export"] as const satisfies readonly EmailTemplate[];

/* Job code loads inside run(), not at import, so Trigger.dev can index these tasks without the backend's env (DATABASE_URL etc.). */
const handlers = () => import("../jobs/handlers.js");

/* All transactional email. Payloads carry ids only; the handler looks up details, so no PII sits in run logs. */
export const sendEmailTask = schemaTask({
  id: "send-email",
  schema: z.object({ template: z.enum(templates), data: z.record(z.unknown()) }),
  queue: { name: "email", concurrencyLimit: 8 },
  retry: { maxAttempts: 3, factor: 2, minTimeoutInMs: 10_000, maxTimeoutInMs: 120_000 },
  run: async ({ template, data }) => (await handlers()).sendEmail(template, data)
});
