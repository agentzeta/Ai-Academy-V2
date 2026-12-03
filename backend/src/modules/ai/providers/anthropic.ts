import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../../config/env.js";
import type { Provider } from "./types.js";

import { keysFor } from "../keypool.js";
/* One client per key; the gateway's fallback chain moves to the next provider if this one fails.
   Key rotation across ANTHROPIC_API_KEYS is round-robin per call. */
const clients = keysFor("anthropic").map(k => new Anthropic({ apiKey: k, maxRetries: 1, timeout: 60_000 }));
let rr = 0;
const pick = () => clients[rr++ % clients.length]!;
const client = clients.length ? { messages: { create: (...a: Parameters<Anthropic["messages"]["create"]>) => pick().messages.create(...a), stream: (...a: Parameters<Anthropic["messages"]["stream"]>) => pick().messages.stream(...a) } } as unknown as Anthropic : null;
void env;

export const anthropic: Provider = {
  name: "anthropic",
  available: () => !!client,
  async complete({ model, system, messages, maxTokens, temperature, signal }) {
    const r = await client!.messages.create({ model, system, messages, max_tokens: maxTokens, temperature }, { signal });
    const text = r.content.map(b => (b.type === "text" ? b.text : "")).join("");
    return { text, inputTokens: r.usage.input_tokens, outputTokens: r.usage.output_tokens, model: r.model };
  },
  async *stream({ model, system, messages, maxTokens, temperature, signal }) {
    const s = client!.messages.stream({ model, system, messages, max_tokens: maxTokens, temperature }, { signal });
    for await (const ev of s) if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
    const final = await s.finalMessage();
    return { inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens, model: final.model };
  }
};
