import { schedules } from "@trigger.dev/sdk";

/* Job code loads inside run(), not at import, so Trigger.dev can index these tasks without the backend's env (DATABASE_URL etc.). */
const handlers = () => import("../jobs/handlers.js");

/* AI key pool health every 10 minutes: revive rested keys that work again, retire revoked ones. */
export const aiKeyHealth = schedules.task({
  id: "ai-key-health",
  cron: "*/10 * * * *",
  queue: { name: "maintenance", concurrencyLimit: 1 },
  run: async () => (await handlers()).checkAiKeys()
});
