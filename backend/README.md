# AI Academy API

Node 20 · TypeScript · Express · Prisma (PostgreSQL 16 + pgvector) · Redis · BullMQ

## Modules

| Module | Path | Purpose |
|---|---|---|
| auth | `src/modules/auth` | Argon2id passwords, 15-minute JWTs, rotating refresh tokens with reuse detection, lockout, TOTP for staff |
| learning | `src/modules/learning` | Programs, curriculum, lesson completion, progress |
| assessment | `src/modules/assessment` | Submissions, AI-drafted review, facilitator approval, credential verification |
| ai | `src/modules/ai` | Multi-provider gateway (Claude, GPT, Gemini), fallback, quotas, monthly budget cap, cost tracking, tutor (SSE streaming), playground compare, preference ratings |
| careers | `src/modules/careers` | Transparent six-factor matching, applications, partner jobs, anonymised talent search |
| cms | `src/modules/cms` | Headless CMS: typed content, workflow state machine, revisions, scheduling, public delivery API, media uploads |
| credentials | `src/modules/credentials` | W3C Verifiable Credentials signed with Ed25519 |
| privacy | `src/modules/privacy` | DPDP consents (itemised, withdrawable) and data principal requests |
| payments | `src/modules/payments` | Razorpay orders and HMAC-verified, idempotent webhooks |
| admin | `src/modules/admin` | Metrics, user roles, leads |
| jobs | `src/jobs`, `src/trigger`, `src/workers` | AI grading drafts, scheduled publishing, site rebuilds, email. Runs on Trigger.dev when `TRIGGER_SECRET_KEY` is set, otherwise on the BullMQ worker ([docs/TRIGGER.md](../docs/TRIGGER.md)) |

## Develop

```bash
cp .env.example .env
docker compose up -d db redis mail
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev          # API on :8080
npm run worker:dev   # background jobs (BullMQ), or `npm run trigger:dev` for Trigger.dev
npm test
```

## Conventions

- Every endpoint validates input with Zod (`middleware/validate.ts`) and returns `{ success, data, meta? }` or `{ success: false, error: { code, message, details? } }`.
- Error messages are written for the person reading them: what happened and what to do next.
- Authorisation is checked twice, by role in middleware and by ownership in the handler.
- Money is stored in paise as integers. Times are stored in UTC and displayed in IST.
- AI calls go through `ai/gateway.ts` only, so quotas, budgets and logging can't be bypassed.
- Learner text is PII-redacted before it's stored (`lib/crypto.ts → redactPII`).

## API reference

`openapi.yaml` (OpenAPI 3.1).
