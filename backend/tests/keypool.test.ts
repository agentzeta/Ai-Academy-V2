import { beforeEach, describe, expect, it, vi } from "vitest";

/* In-memory stand-in for the Redis commands keypool uses. */
const mem = new Map<string, string>();
vi.mock("../src/lib/redis.js", () => ({
  redis: {
    get: async (k: string) => mem.get(k) ?? null,
    set: async (k: string, v: string) => { mem.set(k, v); return "OK"; },
    del: async (k: string) => { mem.delete(k); return 1; },
    incr: async (k: string) => { const n = Number(mem.get(k) ?? 0) + 1; mem.set(k, String(n)); return n; }
  }
}));
vi.mock("../src/lib/logger.js", () => ({ logger: { warn: () => {}, error: () => {}, info: () => {} } }));

const { acquire, report, keyId, keysFor } = await import("../src/modules/ai/keypool.js");

describe("API key pool", () => {
  beforeEach(() => { mem.clear(); process.env.OPENROUTER_API_KEYS = "sk-or-a, sk-or-b ,sk-or-c,sk-or-a"; });

  it("parses, trims and de-duplicates keys", () => expect(keysFor("openrouter")).toEqual(["sk-or-a", "sk-or-b", "sk-or-c"]));

  it("rotates round-robin", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) seen.add((await acquire("openrouter"))!.key);
    expect(seen.size).toBe(3);
  });

  it("skips a rate-limited key until it recovers", async () => {
    await report("openrouter", keyId("sk-or-b"), { status: 429, retryAfterSec: 60 });
    for (let i = 0; i < 6; i++) expect((await acquire("openrouter"))!.key).not.toBe("sk-or-b");
    await report("openrouter", keyId("sk-or-b"), { ok: true });
    const keys = new Set<string>(); for (let i = 0; i < 3; i++) keys.add((await acquire("openrouter"))!.key);
    expect(keys.has("sk-or-b")).toBe(true);
  });

  it("returns null when every key is resting", async () => {
    for (const k of ["sk-or-a", "sk-or-b", "sk-or-c"]) await report("openrouter", keyId(k), { status: 401 });
    expect(await acquire("openrouter")).toBeNull();
  });

  it("falls back to the single-key variable", () => {
    delete process.env.OPENROUTER_API_KEYS; process.env.OPENROUTER_API_KEY = "sk-or-solo";
    expect(keysFor("openrouter")).toEqual(["sk-or-solo"]);
    delete process.env.OPENROUTER_API_KEY;
  });
});
