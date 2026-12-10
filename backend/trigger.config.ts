import { defineConfig } from "@trigger.dev/sdk";
import { prismaExtension } from "@trigger.dev/build/extensions/prisma";

/* Trigger.dev runs the backend's background jobs (grading, CMS publishing, site rebuilds, email, maintenance).
   Tasks live in src/trigger and reuse the job logic in src/jobs/handlers.ts.
   Project ref: Trigger.dev dashboard → Project settings. */
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_REPLACE_ME",
  runtime: "node",
  logLevel: "info",
  maxDuration: 300,
  dirs: ["./src/trigger"],
  retries: {
    enabledInDev: false,
    default: { maxAttempts: 3, factor: 2, minTimeoutInMs: 10_000, maxTimeoutInMs: 120_000, randomize: true }
  },
  build: {
    extensions: [prismaExtension({ mode: "legacy", schema: "prisma/schema.prisma" })]
  }
});
