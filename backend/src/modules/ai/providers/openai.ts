import OpenAI from "openai";
import { keysFor } from "../keypool.js";
import type { Provider } from "./types.js";

/* One client per key in OPENAI_API_KEYS (or OPENAI_API_KEY), used round-robin. */
const clients = keysFor("openai").map(apiKey => new OpenAI({ apiKey, maxRetries: 1, timeout: 60_000 }));
let next = 0;
const client = () => clients[next++ % clients.length]!;

export const openai: Provider = {
  name: "openai",
  available: () => clients.length > 0,
  async complete({ model, system, messages, maxTokens, temperature, signal }) {
    const r = await client().chat.completions.create({ model, max_completion_tokens: maxTokens, temperature, messages: [{ role: "system", content: system }, ...messages] }, { signal });
    return { text: r.choices[0]?.message?.content ?? "", inputTokens: r.usage?.prompt_tokens ?? 0, outputTokens: r.usage?.completion_tokens ?? 0, model: r.model };
  },
  async *stream({ model, system, messages, maxTokens, temperature, signal }) {
    const s = await client().chat.completions.create({ model, max_completion_tokens: maxTokens, temperature, stream: true, stream_options: { include_usage: true }, messages: [{ role: "system", content: system }, ...messages] }, { signal });
    let usage = { inputTokens: 0, outputTokens: 0 };
    for await (const chunk of s) {
      const d = chunk.choices[0]?.delta?.content; if (d) yield d;
      if (chunk.usage) usage = { inputTokens: chunk.usage.prompt_tokens, outputTokens: chunk.usage.completion_tokens };
    }
    return { ...usage, model };
  }
};
