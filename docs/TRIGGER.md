# Background jobs on Trigger.dev

The backend's background jobs run on [Trigger.dev](https://trigger.dev) in production. Locally, the BullMQ worker still runs them, so `docker compose up` works with no Trigger.dev account.

| Task id | File | Replaces | What it does |
|---|---|---|---|
| `grade-submission` | `backend/src/trigger/grading.ts` | `grading` queue | AI draft grade for a submission (a facilitator still approves). Max 4 at a time, 3 attempts. |
| `cms-publish-entry` | `backend/src/trigger/cms.ts` | `cms` queue, `publish` | Publishes a scheduled entry at its `publishAt` time (delayed run). 5 attempts. |
| `cms-rebuild-site` | `backend/src/trigger/cms.ts` | `cms` queue, `rebuild-site` | Fires the GitHub `repository_dispatch` that redeploys GitHub Pages. Debounced 15 s, so a burst of publishes causes one rebuild. |
| `cms-publish-sweep` | `backend/src/trigger/cms.ts` | worker `setInterval` | Every minute: publishes anything overdue. |
| `send-email` | `backend/src/trigger/email.ts` | `email` queue | All transactional email. Delays (such as `trial-ending`) are delayed runs. Payloads hold ids only. |
| `ai-key-health` | `backend/src/trigger/maintenance.ts` | worker `setInterval` | Every 10 minutes: revives rested AI keys and retires revoked ones. |

The job logic lives in `backend/src/jobs/handlers.ts` and is shared by both runners. The API starts jobs through `backend/src/jobs/index.ts`, which picks the runner:

- `TRIGGER_SECRET_KEY` set → Trigger.dev
- not set → BullMQ (`npm run worker`)

When the key is set, the BullMQ worker process idles, so you can stop running it. Redis is still needed for rate limiting and the AI key pool.

## One-time setup

1. **Create the project.** In the [Trigger.dev dashboard](https://cloud.trigger.dev), create an organisation and a project named `ai-academy`. Copy its ref (`proj_…`) from **Project settings**.
2. **Link GitHub.** In GitHub → this repo → **Settings → Secrets and variables → Actions**:
   - secret `TRIGGER_ACCESS_TOKEN`: a personal access token from Trigger.dev → **Account → Personal Access Tokens**
   - variable `TRIGGER_PROJECT_REF`: the `proj_…` ref

   From then on `.github/workflows/trigger-deploy.yml` deploys the tasks on every push to `main` that touches `backend/`. You can also run it by hand from the **Actions** tab.
3. **Give the tasks their environment.** Tasks run on Trigger.dev's servers and connect to your database and Redis directly. In Trigger.dev → **Environment variables → Production**, add:

   | Variable | Notes |
   |---|---|
   | `DATABASE_URL` | Must be reachable from the internet (managed Postgres, or allowlist Trigger.dev's IPs) |
   | `REDIS_URL` | Same |
   | `APP_URL`, `API_URL`, `JWT_ACCESS_SECRET` | Required by the shared config, same values as the API |
   | `NODE_ENV=production` plus `DATA_ENCRYPTION_KEY`, `CREDENTIAL_SIGNING_KEY`, `RAZORPAY_WEBHOOK_SECRET` | Production config requires these |
   | `ANTHROPIC_API_KEY` (and any other AI keys), `MODEL_GRADER` | For grading |
   | `SITE_REBUILD_REPO`, `SITE_REBUILD_TOKEN` | For site rebuilds |
   | `SMTP_URL`, `EMAIL_FROM` | When email delivery is wired up |

4. **Point the API at Trigger.dev.** In the API's environment, set `TRIGGER_SECRET_KEY` to the project's **Production** secret key (`tr_prod_…`, from **API keys**).

## Developing tasks locally

```bash
cd backend
cp .env.example .env          # set TRIGGER_SECRET_KEY to the DEV key (tr_dev_…) and TRIGGER_PROJECT_REF
npx trigger.dev@latest login
npm run trigger:dev           # runs tasks on your machine; runs appear in the dashboard
npm run dev                   # the API now triggers tasks instead of BullMQ jobs
```

Use the dashboard's **Test** page to run a task by hand, for example `cms-publish-sweep` or `grade-submission` with `{ "submissionId": "<uuid>" }`.
