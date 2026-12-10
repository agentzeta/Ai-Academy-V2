import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";
import { gradeSubmission } from "../jobs/handlers.js";

/* AI grading draft for a submission. Never final: a facilitator approves it. */
export const gradeSubmissionTask = schemaTask({
  id: "grade-submission",
  schema: z.object({ submissionId: z.string().uuid() }),
  queue: { name: "grading", concurrencyLimit: 4 },
  retry: { maxAttempts: 3, factor: 2, minTimeoutInMs: 10_000, maxTimeoutInMs: 120_000 },
  maxDuration: 300,
  run: async ({ submissionId }) => {
    const result = await gradeSubmission(submissionId);
    logger.info("Grading finished", { submissionId, ...result });
    return result;
  }
});
