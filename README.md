# AI Academy by AK

The website, learner app, CMS and backend for **AI Academy by AK**, a 16-week, cohort-based program that teaches people to do excellent work alongside AI.

**Live site:** https://agentzeta.github.io/Ai-Academy-V2/ (v1: https://agentzeta.github.io/AI-Academy/)

| Path | What it is |
|---|---|
| `index.html` | Landing page: live tutor demo, readiness quiz, outcomes, pricing, calls to action |
| `learners.html`, `companies.html`, `small-business.html`, `pricing.html` | Inner pages for each audience, plus tiered pricing in USD or INR |
| `builders.html` | Learn by building: Ask any model (OpenRouter), hackathons, workshops, guides, courses, articles, free AI apps |
| `resources.html`, `reader.html` | Learning materials library and in-site reader |
| `signup.html`, `login.html` | 7-day trial and checkout flow, log in |
| `curriculum.html`, `privacy.html`, `terms.html`, `404.html` | Curriculum explorer and legal pages |
| `app.html` | Learner app (learner, facilitator and hiring-partner views). It runs in demo mode until a backend is configured. |
| `admin/` | CMS with an editorial workflow (draft → review → approve → publish/schedule), revisions, SEO checks and an audit log. |
| `assets/` | CSS, JS, curriculum data (`assets/data/curriculum.json`, all 50 modules) and brand assets (logo, mark, favicon, OG image). |
| `backend/` | API, CMS service and workers: Node 20, TypeScript, Express, Prisma/PostgreSQL, Redis/BullMQ. |
| `docs/PRD.md` | Product requirements, including enterprise, security, privacy (DPDP), accessibility and performance criteria. |
| `docs/CMS.md` | CMS roles, workflow and content rules. |
| `docs/DEPLOYMENT.md` | How to deploy the site and the backend. |
| `docs/CODE-REVIEW.md` | December 2026 code review: what was fixed and what is still open. |
| `docs/AI-KEYS.md` | Key rotation, fallbacks and the Ask box. |
| `docs/TRIGGER.md` | Background jobs on Trigger.dev: tasks, GitHub deploys, setup. |
| `docs/PAYMENTS.md` | USD and INR pricing, Razorpay setup, GST. |
| `docs/SMALL-BUSINESS-OFFER.md` | Evaluation of the ₹25k consultation and ₹1L package. |

## Editing pages

The HTML files at the root are generated. Edit the templates in `tools/pages/`, then rebuild:

```bash
python3 tools/build_pages.py        # adds the shared header, footer, security policy and FAQ data
python3 -m http.server 8000 & python3 tools/audit_pages.py http://localhost:8000/   # needs Playwright
```

Content in `assets/data/*.json` (curriculum, learning materials, builder resources) is read directly by the pages and the API. `node tools/check-links.mjs` checks every external link (also runs monthly in GitHub Actions).

## Run the website locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Connect the website to the backend

In `assets/js/config.js`, set `apiBase` to your API origin, e.g. `"https://api.aiacademy.in"`. Then add the site's origin to `CORS_ORIGINS` in the backend's environment. Forms, the tutor, the playground and the CMS switch from demo mode to live mode automatically.

## Backend quick start

```bash
cd backend
cp .env.example .env        # fill in secrets
docker compose up --build   # Postgres, Redis, Mailpit, API, worker (image builds from the repo root)
npx prisma migrate dev && npm run db:seed
```

See `backend/README.md` for details.

## Brand

- **Mark:** an "A" whose right leg is the stem of a "K", with a marigold spark at the apex: AI Academy, by AK.
- **Colours (pastel):** lavender `#EEEBFC`, periwinkle `#8E9BF0` (logo `#7A87EC`), apricot `#F6B496`, sky `#E2F0FB`, action `#5563D8`, ink `#23253F`.
- **Type:** Bricolage Grotesque for interface and headings, Literata for reading text.
