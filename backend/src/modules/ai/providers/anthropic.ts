import Anthropic from "@anthropic-ai/sdk";
import { keysFor } from "../keypool.js";
import type { Provider } from "./types.js";

/* One SDK client per key in ANTHROPIC_API_KEYS (or ANTHROPIC_API_KEY), used round-robin.
   If a call fails, the gateway's fallback chain moves on to the next provider. */
const clients = keysFor("anthropic").map(apiKey => new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 }));
let next = 0;
const client = () => clients[next++ % clients.length]!;

export const anthropic: Provider = {
  name: "anthropic",
  available: () => clients.length > 0,
  async complete({ model, system, messages, maxTokens, temperature, signal }) {
    const r = await client().messages.create({ model, system, messages, max_tokens: maxTokens, temperature }, { signal });
    const text = r.content.map(b => (b.type === "text" ? b.text : "")).join("");
    return { text, inputTokens: r.usage.input_tokens, outputTokens: r.usage.output_tokens, model: r.model };
  },
  async *stream({ model, system, messages, maxTokens, temperature, signal }) {
    const s = client().messages.stream({ model, system, messages, max_tokens: maxTokens, temperature }, { signal });
    for await (const ev of s) if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
    const final = await s.finalMessage();
    return { inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens, model: final.model };
  }
};
