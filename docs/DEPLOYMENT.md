# Deployment

## 1. Website on GitHub Pages

The repository root is the website. `.github/workflows/pages.yml` publishes everything except `backend/` and `docs/`.

1. Push to `main` on `github.com/agentzeta/Ai-Academy-V2`.
2. In the repository, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. The workflow runs on every push and on `repository_dispatch: cms-publish`. The site appears at `https://agentzeta.github.io/Ai-Academy-V2/`.

> GitHub Pages paths are case-sensitive and follow the repository name. If you rename the repository to `Ai-Academy`, the URL becomes `https://agentzeta.github.io/Ai-Academy/`. Update `canonical` links, `sitemap.xml`, `robots.txt` and the absolute paths in `404.html` to match.

### Custom domain (optional)

Add a `CNAME` file containing `aiacademy.in`. At your DNS provider (Namecheap: Domain List → Manage → Advanced DNS), add:

| Type | Host | Value |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | agentzeta.github.io |

Then enable **Enforce HTTPS** in Pages settings.

## 2. Backend

### Recommended: AWS Mumbai (`ap-south-1`)

| Component | Service |
|---|---|
| API and worker containers | ECS Fargate (2 API tasks and 1 worker to start) behind an ALB |
| PostgreSQL 16 + pgvector | RDS (Multi-AZ, PITR, 7–35 day backups, encrypted) |
| Redis | ElastiCache (Redis 7, TLS, auth) |
| Media and uploads | S3 (private, SSE-KMS) + CloudFront |
| Secrets | Secrets Manager, injected as task environment |
| Logs and metrics | CloudWatch + OpenTelemetry; Sentry for errors |
| WAF | AWS WAF managed rules on the ALB |

Lower-cost alternatives for the pilot: Render, Railway or Fly.io with managed Postgres and Redis. Use the same container.

### Steps

```bash
cd backend
docker build -t ai-academy-api .
# push to your registry, then with production env set:
npx prisma migrate deploy
psql "$DATABASE_URL" -f prisma/sql/audit_grants.sql
SEED_ADMIN_EMAIL=you@aiacademy.in SEED_ADMIN_PASSWORD='a-long-unique-password' npm run db:seed
```

Run two processes from the same image:

- API: `node dist/index.js` (health check `/healthz`, readiness check `/readyz`)
- Worker: `node dist/workers/index.js`, **or** run background jobs on Trigger.dev instead and skip the worker. See [TRIGGER.md](TRIGGER.md).

### Production checklist

- [ ] All secrets set; `JWT_ACCESS_SECRET` ≥ 32 random bytes; `DATA_ENCRYPTION_KEY` 32 bytes base64; Ed25519 `CREDENTIAL_SIGNING_KEY`
- [ ] `CORS_ORIGINS` lists only your site origins
- [ ] TLS everywhere; HSTS on
- [ ] Database role for the app is not the owner; audit grants applied
- [ ] Backups restored successfully once
- [ ] AI budget (`AI_MONTHLY_BUDGET_USD`) and alerts configured
- [ ] Razorpay webhook URL `https://api.<domain>/api/v1/webhooks/razorpay` with its secret
- [ ] `SITE_REBUILD_TOKEN`: a fine-grained GitHub token with `contents: read` and `actions: write` on the site repository
- [ ] Staff accounts have two-factor sign-in
- [ ] Privacy notice and terms reviewed by counsel
- [ ] `assets/js/config.js` → `apiBase` set on the website
- [ ] Background jobs: Trigger.dev project created, GitHub secret and variable added, task environment variables set, `TRIGGER_SECRET_KEY` set on the API ([TRIGGER.md](TRIGGER.md))
