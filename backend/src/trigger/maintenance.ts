import { schedules } from "@trigger.dev/sdk";
import { checkAiKeys } from "../jobs/handlers.js";

/* AI key pool health every 10 minutes: revive rested keys that work again, retire revoked ones. */
export const aiKeyHealth = schedules.task({
  id: "ai-key-health",
  cron: "*/10 * * * *",
  queue: { name: "maintenance", concurrencyLimit: 1 },
  run: async () => checkAiKeys()
});
