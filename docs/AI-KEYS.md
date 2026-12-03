# AI keys: rotation, fallbacks and the "Ask any model" box

## On the website (static, GitHub Pages)

The site never contains API keys. The "Ask any model" box on `builders.html` answers in this order:

1. **Academy API** (when `apiBase` is set in `assets/js/config.js`): `POST /api/v1/ask`, served from our key pool.
2. **The visitor's own OpenRouter key** (pasted under "Use your own OpenRouter key"): the browser calls OpenRouter directly. The key is kept in `sessionStorage`, or in `localStorage` if the visitor ticks "Remember".
3. **Demo answers**, with a prompt to add a key or start a trial.

Model choices map to OpenRouter fallback lists (`models` array) in `assets/js/config.js`. OpenRouter tries the next model if the first is down, rate-limited or refuses.

## In the API (key pool)

`backend/src/modules/ai/keypool.ts`

| Situation | What happens |
|---|---|
| Normal | Round-robin across all healthy keys in a pool (`OPENROUTER_API_KEYS=k1,k2,k3`) |
| 429 rate limited | That key rests for `Retry-After` (default 60 s); the request retries on the next key |
| 402 out of credit | Key rests for 1 hour; an error-level log fires (route it to Sentry or Slack) |
| 401/403 revoked or wrong | Key rests for 24 hours; error-level alert |
| 5xx or timeout | Key rests for 15 s |
| Every 10 minutes | The worker probes every key with a cheap call and revives the ones that work |
| OpenRouter fully down | `/ask` falls back to direct Anthropic → OpenAI → Google through the gateway |

The admin endpoint `GET /api/v1/admin/ai/keys` shows each key's health by hashed ID. Raw keys are never logged or stored outside process memory.

**Rotating a key without downtime:** add the new key to the list and deploy, confirm it shows as healthy, then remove the old key and deploy again.

**Spend control:** keys also count toward `AI_MONTHLY_BUDGET_USD`. Anonymous visitors get 3 questions a day per IP; signed-in users use their plan's quota. On OpenRouter, give each key its own credit limit so a leaked key can't drain your account.
