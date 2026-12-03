import { redis } from "../../lib/redis.js";
import { logger } from "../../lib/logger.js";
import { sha256 } from "../../lib/crypto.js";

/**
 * Rotating API-key pool with health tracking, so keys don't run out or go stale.
 *
 * - Keys come from env as comma-separated lists: OPENROUTER_API_KEYS, ANTHROPIC_API_KEYS, OPENAI_API_KEYS, GOOGLE_AI_API_KEYS
 *   (the single-key variables still work). Rotate keys by adding the new one, deploying, then removing the old one.
 * - Selection: round-robin across healthy keys (atomic Redis counter), skipping keys that are cooling down or dead.
 * - 429 rate limit → cool down for Retry-After (default 60s). 402 out of credit → cool down 1h and alert.
 *   401/403 → mark dead for 24h and alert (revoked or wrong key). 5xx/timeouts → short 15s cool-down.
 * - A worker job runs healthCheck() every 10 minutes and revives keys that work again.
 * Only a short hash of each key is stored in Redis or logs; raw keys never leave process memory.
 */
export type PoolName = "openrouter" | "anthropic" | "openai" | "google";

const ENV: Record<PoolName, [string, string]> = {
  openrouter: ["OPENROUTER_API_KEYS", "OPENROUTER_API_KEY"],
  anthropic: ["ANTHROPIC_API_KEYS", "ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEYS", "OPENAI_API_KEY"],
  google: ["GOOGLE_AI_API_KEYS", "GOOGLE_AI_API_KEY"]
};

export function keysFor(pool: PoolName): string[] {
  const [many, one] = ENV[pool];
  const list = (process.env[many] ?? process.env[one] ?? "").split(",").map(k => k.trim()).filter(Boolean);
  return [...new Set(list)];
}

export const keyId = (key: string) => sha256(key).slice(0, 12);
const stateKey = (pool: PoolName, id: string) => `keypool:${pool}:${id}`;

type KeyState = { until: number; reason: string };

async function state(pool: PoolName, id: string): Promise<KeyState | null> {
  const v = await redis.get(stateKey(pool, id));
  return v ? JSON.parse(v) as KeyState : null;
}

/** Next healthy key, round-robin. Returns null when every key is unavailable. */
export async function acquire(pool: PoolName): Promise<{ key: string; id: string } | null> {
  const keys = keysFor(pool); if (!keys.length) return null;
  const start = await redis.incr(`keypool:${pool}:rr`);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length]!; const id = keyId(key);
    const s = await state(pool, id);
    if (!s || s.until < Date.now()) return { key, id };
  }
  return null;
}

/** Report the outcome of a call so the pool can rest or retire the key. */
export async function report(pool: PoolName, id: string, outcome: { ok: true } | { status: number; retryAfterSec?: number }) {
  if ("ok" in outcome) { await redis.del(stateKey(pool, id)); await redis.incr(`keypool:${pool}:${id}:ok`); return; }
  const { status } = outcome;
  const [ms, reason] = status === 429 ? [(outcome.retryAfterSec ?? 60) * 1000, "rate_limited"]
    : status === 402 ? [3_600_000, "out_of_credit"]
    : status === 401 || status === 403 ? [86_400_000, "invalid"]
    : [15_000, "upstream_error"];
  await redis.set(stateKey(pool, id), JSON.stringify({ until: Date.now() + ms, reason }), "PX", ms);
  await redis.incr(`keypool:${pool}:${id}:fail`);
  const log = reason === "invalid" || reason === "out_of_credit" ? logger.error.bind(logger) : logger.warn.bind(logger);
  log({ pool, keyId: id, reason, status }, "api key rested");
}

/** Snapshot for the admin dashboard. */
export async function status() {
  const out: Record<string, { id: string; healthy: boolean; reason?: string; until?: string }[]> = {};
  for (const pool of Object.keys(ENV) as PoolName[]) {
    out[pool] = await Promise.all(keysFor(pool).map(async k => {
      const id = keyId(k); const s = await state(pool, id);
      return s && s.until > Date.now() ? { id, healthy: false, reason: s.reason, until: new Date(s.until).toISOString() } : { id, healthy: true };
    }));
  }
  return out;
}

/** Cheap liveness probe per key; run by the worker every 10 minutes. */
export async function healthCheck() {
  const probes: Record<PoolName, (k: string) => Promise<Response>> = {
    openrouter: (k) => fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${k}` } }),
    anthropic: (k) => fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": k, "anthropic-version": "2023-06-01" } }),
    openai: (k) => fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${k}` } }),
    google: (k) => fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(k)}`)
  };
  for (const pool of Object.keys(ENV) as PoolName[]) {
    for (const key of keysFor(pool)) {
      const id = keyId(key);
      try {
        const r = await probes[pool](key);
        if (r.ok) await report(pool, id, { ok: true });
        else if ([401, 402, 403].includes(r.status)) await report(pool, id, { status: r.status });
      } catch (err) { logger.warn({ pool, keyId: id, err }, "key health probe failed"); }
    }
  }
}
