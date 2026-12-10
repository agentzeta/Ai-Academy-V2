import { logger, schedules, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";

const cmsQueue = { name: "cms", concurrencyLimit: 2 };

/* Job code loads inside run(), not at import, so Trigger.dev can index these tasks without the backend's env (DATABASE_URL etc.). */
const handlers = () => import("../jobs/handlers.js");

/* Publishes one scheduled entry. Triggered with `delay: publishAt`. */
export const publishCmsEntryTask = schemaTask({
  id: "cms-publish-entry",
  schema: z.object({ entryId: z.string().uuid() }),
  queue: cmsQueue,
  retry: { maxAttempts: 5, factor: 2, minTimeoutInMs: 30_000, maxTimeoutInMs: 600_000 },
  run: async ({ entryId }) => {
    const result = await (await handlers()).publishCmsEntry(entryId);
    logger.info("Scheduled publish", { entryId, ...result });
    return result;
  }
});

/* Asks GitHub Actions to rebuild the static site. Triggered with a debounce, so a burst of publishes causes one rebuild. */
export const rebuildSiteTask = schemaTask({
  id: "cms-rebuild-site",
  schema: z.object({ reason: z.string().max(200) }),
  queue: cmsQueue,
  retry: { maxAttempts: 3, factor: 2, minTimeoutInMs: 10_000, maxTimeoutInMs: 120_000 },
  run: async ({ reason }) => (await handlers()).rebuildSite(reason)
});

/* Safety net: publishes anything overdue, in case a delayed run was cancelled or lost. */
export const cmsPublishSweep = schedules.task({
  id: "cms-publish-sweep",
  cron: "* * * * *",
  queue: { name: "cms-sweep", concurrencyLimit: 1 },
  run: async () => {
    const result = await (await handlers()).sweepScheduledCms();
    if (result.due) logger.info("Sweep published overdue entries", result);
    return result;
  }
});
