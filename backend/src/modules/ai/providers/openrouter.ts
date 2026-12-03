import { acquire, report } from "../keypool.js";
import type { ChatMessage } from "./types.js";

/** OpenRouter chat completions with the `models` fallback list and pool-managed keys.
 *  Retries on another key when one is rate-limited, out of credit or rejected. */
export async function openrouterChat(p: { models: string[]; system: string; messages: ChatMessage[]; maxTokens: number; referer?: string; signal?: AbortSignal }) {
  const attempts = 3;
  let lastStatus = 0;
  for (let i = 0; i < attempts; i++) {
    const k = await acquire("openrouter"); if (!k) break;
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", signal: p.signal ?? AbortSignal.timeout(60_000),
      headers: { Authorization: `Bearer ${k.key}`, "Content-Type": "application/json", "HTTP-Referer": p.referer ?? "https://aiacademy.in", "X-Title": "AI Academy by AK" },
      body: JSON.stringify({ model: p.models[0], models: p.models, max_tokens: p.maxTokens, messages: [{ role: "system", content: p.system }, ...p.messages] })
    }).catch(() => null);
    if (!r) { await report("openrouter", k.id, { status: 503 }); lastStatus = 503; continue; }
    if (r.ok) {
      const j = await r.json() as { model: string; choices: { message: { content: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number } };
      await report("openrouter", k.id, { ok: true });
      return { text: j.choices[0]?.message.content ?? "", model: j.model, inputTokens: j.usage?.prompt_tokens ?? 0, outputTokens: j.usage?.completion_tokens ?? 0, fallbackUsed: j.model !== p.models[0] };
    }
    lastStatus = r.status;
    await report("openrouter", k.id, { status: r.status, retryAfterSec: Number(r.headers.get("retry-after")) || undefined });
    if (r.status === 400) break; // bad request won't improve on another key
  }
  throw Object.assign(new Error("OpenRouter unavailable"), { status: lastStatus });
}
