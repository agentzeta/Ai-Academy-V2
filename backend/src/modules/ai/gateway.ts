import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";
import { tooMany, unavailable } from "../../lib/errors.js";
import { costMicros } from "./pricing.js";
import { anthropic } from "./providers/anthropic.js";
import { google } from "./providers/google.js";
import { openai } from "./providers/openai.js";
import type { CompletionRequest, CompletionResult, Provider } from "./providers/types.js";

export type ModelAlias = "claude" | "gpt" | "gemini";
export type Purpose = "tutor" | "playground" | "grading" | "matching" | "interview";

export const MODELS: Record<ModelAlias, { provider: Provider; model: () => string; label: string }> = {
  claude: { provider: anthropic, model: () => env.MODEL_CLAUDE, label: "Claude" },
  gpt: { provider: openai, model: () => env.MODEL_GPT, label: "GPT" },
  gemini: { provider: google, model: () => env.MODEL_GEMINI, label: "Gemini" }
};
const FALLBACK: ModelAlias[] = ["claude", "gpt", "gemini"];

export const DAILY_LIMITS: Record<string, number> = { free: 10, pro: 200, teams: 200, cohort: 200, executive: 200 };
const istDay = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const month = () => new Date().toISOString().slice(0, 7);

/** Reserve `n` calls from the user's daily quota atomically. Throws when exhausted. */
export async function reserveQuota(userId: string, plan: string, n = 1) {
  const key = `quota:${userId}:${istDay()}`;
  const limit = DAILY_LIMITS[plan] ?? DAILY_LIMITS.standard!;
  const used = await redis.incrby(key, n);
  if (used === n) await redis.expire(key, 36 * 3600);
  if (used > limit) {
    await redis.decrby(key, n);
    throw tooMany(`You've used all ${limit} AI calls for today. Your quota resets at midnight IST.`);
  }
  return { used, limit, warn: used / limit >= 0.8 };
}

export async function usageToday(userId: string, plan: string) {
  const used = Number(await redis.get(`quota:${userId}:${istDay()}`) ?? 0);
  return { used, limit: DAILY_LIMITS[plan] ?? 200 };
}

async function assertBudget() {
  const spent = Number(await redis.get(`ai:spend:${month()}`) ?? 0) / 1e6;
  if (spent >= env.AI_MONTHLY_BUDGET_USD) throw unavailable("AI features are paused for the rest of the month while we review usage. Your other work is unaffected.");
  if (spent >= env.AI_MONTHLY_BUDGET_USD * 0.8) logger.warn({ spent }, "AI budget above 80%");
}

async function record(meta: { userId?: string; cohortId?: string; purpose: Purpose; provider: string; model: string; inputTokens: number; outputTokens: number; latencyMs: number; ok: boolean }) {
  const cost = costMicros(meta.model, meta.inputTokens, meta.outputTokens);
  await Promise.all([
    redis.incrby(`ai:spend:${month()}`, Number(cost)),
    prisma.llmUsage.create({ data: { ...meta, costUsdMicros: cost } })
  ]).catch(err => logger.error({ err }, "failed to record LLM usage"));
}

/** Completion with provider fallback, usage logging and budget enforcement. */
export async function complete(alias: ModelAlias, req: Omit<CompletionRequest, "model">, meta: { userId?: string; cohortId?: string; purpose: Purpose; allowFallback?: boolean; modelOverride?: string }): Promise<CompletionResult & { alias: ModelAlias; latencyMs: number }> {
  await assertBudget();
  const chain = meta.allowFallback ? [alias, ...FALLBACK.filter(a => a !== alias)] : [alias];
  let lastErr: unknown;
  for (const a of chain) {
    const m = MODELS[a]; if (!m.provider.available()) continue;
    const model = a === alias && meta.modelOverride ? meta.modelOverride : m.model();
    const t0 = Date.now();
    try {
      const r = await m.provider.complete({ ...req, model });
      const latencyMs = Date.now() - t0;
      await record({ ...meta, provider: m.provider.name, model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, latencyMs, ok: true });
      return { ...r, alias: a, latencyMs };
    } catch (err) {
      lastErr = err;
      await record({ ...meta, provider: m.provider.name, model, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - t0, ok: false });
      logger.warn({ err, alias: a }, "LLM call failed, trying fallback");
    }
  }
  logger.error({ err: lastErr }, "all LLM providers failed");
  throw unavailable("The AI service isn't responding right now. Try again in a minute.");
}

/** Streaming variant used by the tutor (no cross-provider fallback mid-stream). */
export async function* stream(alias: ModelAlias, req: Omit<CompletionRequest, "model">, meta: { userId?: string; cohortId?: string; purpose: Purpose; modelOverride?: string }) {
  await assertBudget();
  const m = MODELS[alias];
  if (!m.provider.available()) throw unavailable(`${m.label} isn't configured on this server.`);
  const model = meta.modelOverride ?? m.model(); const t0 = Date.now();
  const it = m.provider.stream({ ...req, model });
  let r = await it.next(); let text = "";
  while (!r.done) { text += r.value; yield r.value; r = await it.next(); }
  await record({ ...meta, provider: m.provider.name, model: r.value.model, inputTokens: r.value.inputTokens, outputTokens: r.value.outputTokens, latencyMs: Date.now() - t0, ok: true });
  return text;
}
