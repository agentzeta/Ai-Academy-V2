# AI Academy by AK: Product Requirements Document

| | |
|---|---|
| **Version** | 2.1 (v2.0 plus the December 2026 redesign; supersedes Application Spec v1.0) |
| **Date** | 3 December 2026 |
| **Owner** | AK, Founder |
| **Status** | Draft for review |
| **Audience** | Founding team, engineering, curriculum, partnerships, investors |

---

## 1. Summary

AI Academy by AK is a cohort-based program that teaches working people to do excellent work alongside AI. It pairs practical AI fluency with human skills such as judgment, communication and leadership. Learners are assessed by a verified portfolio of real work, not grades, and partner companies supply the briefs that learners work on and hire from.

This PRD covers v1 of the platform: the public website, the learner app, the facilitator and partner portals, the headless CMS, and the backend that serves them.

### 1.1 What changed from the February spec, and why

The February documents describe a capable platform. This version keeps their core (50-module curriculum, AI tutor, multi-model playground, portfolio, corporate portal) and changes six things:

| # | Change | Why |
|---|---|---|
| 1 | **Data flywheel becomes opt-in and paid** ("paid annotation track"). It is off by default, separate from coursework, and learners earn ₹10–50 for each accepted task. | Training on learner data by default creates DPDP Act consent risk and undermines trust. Paid, consented annotation produces higher-quality data and is a recruiting hook, not a liability. |
| 2 | **No "90%+ placement" claim at launch.** Instead: a guarantee of at least three partner briefs or interviews per Full Program learner, plus placement results published for every cohort. | An unproven outcome claim is a consumer-protection risk (CCPA guidelines on misleading ads, 2022) and a credibility risk with corporates. |
| 3 | **Verified credentials** (W3C Verifiable Credentials, signed with Ed25519) replace "blockchain-style hashes". | Same verifiability, standard format, no chain dependency, and it works with LinkedIn and DigiLocker-style wallets. |
| 4 | **Modular monolith first, services later.** One TypeScript API with clear module boundaries, PostgreSQL (with pgvector), Redis and S3. No MongoDB, Pinecone, Elasticsearch or Kubernetes at launch. | The February architecture has 9 datastores for a 30-learner pilot. One Postgres covers relational, document (JSONB), vector and full-text needs until roughly 50,000 learners. Fewer moving parts means faster delivery and a smaller security surface. |
| 5 | **Static-first public site** (GitHub Pages or any CDN) with a headless CMS behind an editorial workflow. | The marketing site has no reason to depend on the API being up. It loads fast, is cheap to host, and stays secure. |
| 6 | **Indic languages from day one in the tutor** (Hindi, Tamil, Telugu), not Phase 3. | Language is a differentiator in the Indian market and costs little with current models. |


### 1.2 What changed in v2.1 (December 2026 redesign)

| Area | Change |
|---|---|
| Brand | Pastel palette (lavender, periwinkle, apricot) replaces teal and mustard. The logo shape is unchanged. |
| Positioning | Copy is about outcomes ("be in control while hiring changes"), with a measured promise: at least 3x faster on the tasks you hand to AI, scored by a week-1 vs week-16 benchmark. |
| Conversion | The landing page has a live tutor demo (no sign-up), a 2-minute readiness quiz, a 7-day Pro trial with no card, pricing with currency and period toggles, email capture and a sticky mobile CTA. |
| Pricing | Tiers in USD with INR checkout: Free, Pro ($19/mo, $149/yr), Career Cohort ($799), Executive ($1,999), Teams ($39/seat). See `docs/PAYMENTS.md`. |
| New pages | For learners, For companies (ROI calculator, team plans), Small business (free check → ₹25k consultation → ₹1L package; see `docs/SMALL-BUSINESS-OFFER.md`), Pricing, Learning materials, Reader, Sign-up flow, Log in. |
| Learning materials | 84 curated resources: free courses, books, guides, communities, newsletters, plus a Pro technical library (interpretability, inference, compute, chips). We link to originals and don't re-host. YouTube lectures play in the in-site reader; other providers open in a new tab while notes, progress and the tutor stay on our site. |
| App | Trial banner, Plan and billing view, Learning materials view, GPT and Gemini comparison gated to Pro. |
| Backend | `billing` module (plans, trial, Razorpay orders and subscriptions, webhook, cancellation, small-business services), `resources` module, plan-based AI quotas (`402 UPGRADE_REQUIRED` for gated features). |

**Requirements added**

| ID | Requirement | Priority |
|---|---|---|
| B-1 | 7-day Pro trial without a card, one per person, reminder email 2 days before the end | P0 |
| B-2 | USD list prices; the INR price is applied when the billing country is India; GST invoice for INR | P0 |
| B-3 | Pro subscription by UPI AutoPay or card mandate (INR) and by international card (USD) | P0 |
| B-4 | Career Cohort payable at once, in 3 instalments, or by no-cost EMI (INR) | P1 |
| B-5 | Cancel anytime; access continues to the end of the paid period | P0 |
| R-1 | Learning library with category tabs, level, cost and format filters, search, sorting and 12-per-page pagination | P0 |
| R-2 | In-site reader: YouTube embeds, notes, completion and tutor; providers that block embedding open in a new tab | P0 |
| R-3 | Pro technical library: titles visible to everyone, study paths and notes for Pro only | P1 |
| R-4 | Monthly link and price check of every resource; "last checked" date shown on the page | P1 |
| L-14 | Builders page: Ask any model (OpenRouter with model fallbacks; visitor key or Academy key pool), hackathons, workshops, guides, training materials, free university courses, X/Medium/LinkedIn, free AI apps | P0 |
| L-15 | API key pool: multiple keys per provider, round-robin, automatic rest on 429/402/401, health probes every 10 minutes, admin health view | P0 |
| S-1 | Small-business funnel: free check, paid consultation credited within 30 days, fixed-menu package, optional care plan | P1 |

**Claims policy.** "3x" is presented as a target that is measured, not a guarantee. The CMS outcome-claim rule (C-10) applies to any page that states results.

## 2. Problem and opportunity

- Indian enterprises report AI skills shortages across functions, not only in engineering. The bottleneck is people who can use AI with judgment in their own domain.
- Existing options sit at two ends. University programs are long and theoretical. Short online courses teach tools that change within months and have low completion rates.
- Employers can't see *how* a candidate works with AI. A certificate says nothing about judgment.

**Opportunity:** a short, intensive, cohort program whose output is verifiable evidence of good work, connected directly to employers who supply the problems.

## 3. Goals and non-goals

### 3.1 Goals for v1 (pilot plus first public cohorts, Feb–Dec 2027)

| Goal | Metric | Target |
|---|---|---|
| Learners finish | Completion rate, Full Program | ≥ 80% |
| Learners rate it highly | NPS at week 16 | ≥ 50 |
| Work is employer-grade | Share of capstones rated ≥ 4/5 by partner reviewers | ≥ 60% |
| Partners engage | Active partner companies | 20 by month 12 |
| Learners get opportunities | Learners with ≥ 3 interviews or paid briefs within 60 days of finishing | ≥ 75% |
| Unit economics hold | Gross margin per learner | ≥ 50% |
| Platform is reliable | Monthly availability, learner app and API | ≥ 99.9% |

### 3.2 Non-goals for v1

- Native mobile apps. The web app is responsive and installable as a PWA.
- Self-serve, non-cohort courses.
- Selling datasets to AI labs. The annotation pipeline is built, but no commercial licensing happens before legal review and at least 10,000 consented samples.
- Fine-tuning our own models.
- Live video infrastructure. We integrate Google Meet and Zoom.

## 4. Users

| Persona | Who | Top jobs to be done |
|---|---|---|
| **Learner** | Final-year students and fresh graduates (21–25), IT professionals reskilling (25–35), career changers (28–40) | Know what to do today; learn with a tutor that doesn't do the work for them; build a portfolio employers trust; get introductions |
| **Facilitator ("Wizard")** | Practitioners with 5+ years of experience, 10–15 hours a week, pods of up to 15 | Review work quickly and fairly; spot learners who are struggling; run live sessions |
| **Partner** | HR and talent teams, L&D, hiring managers | Find proven people; get real problems worked on; upskill their own staff |
| **Editor** | Academy content and marketing team | Publish accurate content safely, with review |
| **Admin and ops** | Founding team, support | Manage users, cohorts, payments, AI spend, compliance requests |

## 5. Product scope and requirements

Priority: **P0** is needed for the pilot (Feb 2027). **P1** is needed for the first public cohort (May 2027). **P2** is later.

### 5.1 Public website (static)

| ID | Requirement | Priority |
|---|---|---|
| W-1 | Landing page with an interactive 50-module map, approach, program path, tutor preview, programs and fees, partner section, FAQ, application form | P0 |
| W-2 | Curriculum explorer: filter by part, search, module detail with objectives, daily plan, exercises and assessment; deep links to `#module-N` | P0 |
| W-3 | Partner page with options, process and a contact form | P0 |
| W-4 | Application form: client and server validation, honeypot plus rate limiting, explicit consent checkbox, UTM capture, fallback to email if the API is unavailable | P0 |
| W-5 | Privacy notice and terms (counsel-reviewed before launch), cookie-free analytics | P0 |
| W-6 | SEO: semantic HTML, canonical URLs, Open Graph, JSON-LD (`EducationalOrganization`, `Course`), sitemap, robots | P0 |
| W-7 | Content managed in the CMS and published by a build that regenerates static pages | P1 |
| W-8 | Hindi version of key pages | P2 |

### 5.2 Learner app

| ID | Requirement | Priority |
|---|---|---|
| L-1 | Sign up and sign in with email and password, Google, or a magic link; email verification | P0 |
| L-2 | Today view: current module, this week's tasks, live sessions, waiting feedback, progress by part, streak | P0 |
| L-3 | Learn view: lesson list with completion, lesson content (Markdown with code and embeds), exercise, assessment criteria, tutor side panel | P0 |
| L-4 | AI tutor: modes (Socratic default, Explain, Debug, Review, Study plan); module-aware context; English, Hindi, Tamil and Telugu; refuses to answer graded work; streaming responses | P0 |
| L-5 | Playground: one prompt across up to 3 models side by side; templates; latency and token display; "pick as best" with a reason; daily quota per plan with an 80% warning | P0 |
| L-6 | Submissions: text plus file upload (up to 25 MB, virus-scanned), status tracking, re-review request | P0 |
| L-7 | Portfolio: artifacts per module, verified credential per approved piece, skill profile derived from reviewed work, public share link, PDF export, pseudonymous by default for partners | P0 |
| L-8 | Careers: matches with a score broken down by factor, request introduction, application tracking | P1 |
| L-9 | Mock interviews with AI feedback | P1 |
| L-10 | Privacy and data: consent toggles, data export, deletion request, nominee | P0 |
| L-11 | Pod chat and discussion threads | P1 |
| L-12 | Notifications: in-app and email, with a weekly digest | P0 |
| L-13 | Installable PWA with offline reading of completed lessons | P2 |

### 5.3 Facilitator portal

| ID | Requirement | Priority |
|---|---|---|
| F-1 | Review queue: AI-drafted score and feedback per rubric criterion; facilitator must approve or edit before the learner sees it; every override is logged | P0 |
| F-2 | Cohort view: progress, streaks and attendance, with at-risk flags (no activity for 3+ days, 2+ missed sessions, falling scores) | P0 |
| F-3 | Session management: schedule, Meet/Zoom link, attendance | P1 |
| F-4 | Rubric editor, per assignment | P1 |

### 5.4 Partner portal

| ID | Requirement | Priority |
|---|---|---|
| P-1 | Talent search on anonymised portfolios (skills, domain, location, verified pieces), introduction requests that the learner must accept | P1 |
| P-2 | Project briefs: submit, scope, assign to a team, track, rate | P0 (manual ops behind it for the pilot) |
| P-3 | Job and internship postings with an applicant pipeline | P1 |
| P-4 | Private cohorts: bulk enrolment, progress and ROI dashboard | P2 |

### 5.5 CMS

| ID | Requirement | Priority |
|---|---|---|
| C-1 | Content types: page, blog post, program, module, lesson, FAQ, testimonial, media | P0 |
| C-2 | Editorial workflow: draft → in review → approved → published or scheduled → archived, with changes-requested loops; permissions by role (author, editor, publisher, admin) | P0 |
| C-3 | Revisions: every save creates an immutable revision; restore any revision; the live version stays up while a new draft is reviewed | P0 |
| C-4 | Scheduled publishing, via a worker that publishes at the scheduled time and retries on failure | P0 |
| C-5 | Localisation: one entry per locale (en, hi, ta, te), linked as translations | P1 |
| C-6 | SEO fields with length checks and a search-result preview; slug validation and uniqueness per type and locale | P0 |
| C-7 | Media library: S3 upload via signed URLs, image resizing, required alt text, virus scan | P1 |
| C-8 | Publishing webhook that triggers a static rebuild of the public site (GitHub Actions `repository_dispatch`) | P1 |
| C-9 | Append-only audit log of every change and transition, kept for 7 years | P0 |
| C-10 | Content rules: testimonials require consent on file; outcome claims (placement %, salary) need a linked evidence document before they can be published | P0 |

### 5.6 Admin and operations

Users and roles, cohorts and pods, programs and pricing, payments (Razorpay: orders, webhooks, refunds, GST invoices), scholarships, AI spend by user, cohort and model, support tickets, DPDP request queue (access, correction, erasure, nomination) with SLA timers. All P0 except the support desk, which is P1 and uses a third-party tool at first.

## 6. Key flows

1. **Apply → admit → pay → onboard.** Website form → lead in CRM table → facilitator call scheduled → admit → Razorpay payment link (EMI available) → webhook confirms → account invite → onboarding checklist.
2. **Learn → submit → review → portfolio.** Lesson → exercise in playground → submission → AI draft review (queued job) → facilitator approves or edits → learner notified → on approval, artifact added to portfolio and a credential issued.
3. **Brief → team → delivery → hire.** Partner submits brief → ops scopes it (NDA, data-sharing agreement) → assigned to a team at the next integration module → weekly updates → partner rates → partner requests introductions → learner accepts → interview.
4. **Content change.** Author drafts → submits → editor requests changes or approves → publisher publishes or schedules → webhook rebuilds the site → audit entry written.

## 7. AI system requirements

| Area | Requirement |
|---|---|
| Gateway | A single LLM gateway abstracts providers (Anthropic, OpenAI, Google). Model IDs live in config, not code. Routing uses the requested model, with a fallback chain on provider errors or timeouts. |
| Limits | Per-user daily quotas by plan (Free 50, Standard 200, Premium 500 calls). Per-cohort and global monthly budget caps with alerts at 80% and a hard stop at 100%. Max tokens per request is capped. |
| Tutor policy | The system prompt carries module context and the "no graded answers" rule. Submissions in progress are detected via assignment fingerprints and the tutor switches to hints. |
| Safety | Input moderation; prompt-injection hardening (user content is delimited, tools aren't exposed to the tutor); output moderation; PII redaction before logging; refusal of self-harm and illegal content, with a crisis-resource path. |
| Grading | The AI drafts only. A human approves every grade. The rubric is applied per criterion with evidence quotes. A sample of facilitator overrides is reviewed weekly to measure drift. |
| Evaluation | A golden set of 200 tutor prompts and 50 graded submissions is run nightly against the current models; a release is blocked if quality drops by more than 5%. |
| Observability | Every call is logged with user, purpose, model, tokens, cost, latency and outcome. Content is stored separately with redaction, under a retention policy. |
| Transparency | The UI labels AI output, shows which model answered, and states that it can be wrong. |

## 8. Non-functional requirements

### 8.1 Performance

- Public site: LCP < 2.0 s and CLS < 0.05 on a mid-range Android on 4G; page weight < 300 KB before fonts.
- Learner app: time to interactive < 3 s; API p95 < 300 ms for non-AI endpoints; tutor first token < 2 s at p95.

### 8.2 Availability and resilience

- 99.9% monthly for the API and app. The static site is served from a CDN.
- Recovery objectives: RPO 15 minutes (point-in-time recovery), RTO 1 hour. Backups are encrypted and copied to a second region. Restores are tested quarterly.
- Graceful degradation: if AI providers are down, the tutor shows a clear message and the rest of the app keeps working.

### 8.3 Security

- OWASP ASVS Level 2 as the baseline.
- Authentication: Argon2id password hashing; short-lived access JWT (15 minutes) plus a rotating refresh token in an httpOnly, Secure, SameSite=Strict cookie, with reuse detection; optional TOTP, which is mandatory for staff.
- Authorisation: RBAC plus resource ownership checks in the service layer, with deny by default.
- Input validation with Zod on every endpoint. Parameterised queries only, through Prisma.
- HTTP security headers via Helmet: strict CSP, HSTS, frame-ancestors none, and a Referrer-Policy. CORS uses an allowlist.
- Rate limits per IP and per user, with Redis-backed buckets. Login lockout with exponential backoff.
- Secrets live in AWS Secrets Manager, never in the repo. Dependencies are scanned with Dependabot and `npm audit` in CI. SAST with CodeQL. Container images are scanned with Trivy.
- Uploads: signed S3 URLs, content-type sniffing and antivirus scanning, and files are never served from the app origin.
- Annual penetration test plus one before launch, and a responsible-disclosure page.

### 8.4 Privacy and compliance

- **India DPDP Act, 2023** and DPDP Rules: explicit, itemised consent with withdrawal as easy as giving it; notice in English and the learner's language; rights to access, correction, erasure, grievance redressal and nomination; breach notification to the Board and affected users; a DPO contact. Verifiable parental consent if anyone under 18 enrols (not targeted in v1).
- **GDPR readiness** for learners in the EU: lawful basis records, data processing agreements with every sub-processor, standard contractual clauses for transfers.
- Data residency: primary storage in AWS `ap-south-1`. AI providers receive only what's needed, under zero-retention API terms where available.
- Retention: leads 12 months; learner records 7 years for credential verification; AI conversation content 18 months, then deleted or anonymised; audit logs 7 years.
- Consumer protection: no outcome claims without evidence (CMS rule C-10); clear refund policy.
- Payments: Razorpay handles card data (PCI DSS scope stays with them); GST-compliant invoices.
- Planned: SOC 2 Type II (year 2), ISO 27001 (year 3).

### 8.5 Accessibility

- WCAG 2.2 AA: keyboard access, visible focus, a skip link, labelled forms with inline errors, contrast ≥ 4.5:1, reduced-motion support, ARIA live regions for chat and form status. Screen reader testing with NVDA and VoiceOver before each release.

### 8.6 Internationalisation

- UI strings externalised. Content locales: en, hi, ta, te. Dates and currency formatted for en-IN, with Indian digit grouping (₹1,50,000).

### 8.7 Observability

- Structured JSON logs (pino) with request IDs; OpenTelemetry traces; metrics for RED (rate, errors, duration) per route, queue depth, and AI cost per hour. Alerts route to on-call. Sentry for frontend and backend errors.

## 9. Architecture overview

```
           ┌────────────────────┐      ┌───────────────────────┐
 Visitors ─▶ Static site (CDN /  │      │ Learner / Wizard /    │
           │ GitHub Pages)       │      │ Partner / CMS apps    │
           └─────────┬──────────┘      └──────────┬────────────┘
                     │  forms, CMS build             │ HTTPS (JWT)
                     ▼                               ▼
              ┌──────────────────────────────────────────────┐
              │  API — Node 20, Express, TypeScript          │
              │  modules: auth · users · learning · assess   │
              │  ai-gateway · careers · cms · leads · pay    │
              │  admin · privacy · audit                      │
              └───────┬──────────────┬──────────────┬────────┘
                      │              │              │
              ┌───────▼─────┐ ┌──────▼──────┐ ┌─────▼──────────┐
              │ PostgreSQL  │ │ Redis       │ │ Worker (BullMQ)│
              │ + pgvector  │ │ cache, rate │ │ AI grading,    │
              │ + FTS       │ │ limit, queue│ │ publish, email │
              └─────────────┘ └─────────────┘ └────────────────┘
                      S3 (media, uploads) · Anthropic / OpenAI / Google APIs
```

A detailed API surface is in `backend/openapi.yaml` and the data model in `backend/prisma/schema.prisma`.

## 10. Release plan

| Milestone | Date | Scope |
|---|---|---|
| M0: website live | Dec 2026 | Static site, applications by email/form, curriculum explorer, clickable app demo |
| M1: pilot platform | Feb 2027 | All P0: auth, learn, tutor, playground, submissions with AI-drafted review, portfolio, CMS with workflow, payments, privacy center |
| M2: pilot cohort (30) | Feb–May 2027 | Run, measure, fix |
| M3: public launch | May 2027 | P1: careers, partner portal, talent search, pod chat, CMS media and localisation, site rebuild webhook |
| M4: scale | H2 2027 | P2: private cohorts, Hindi site, PWA offline, annotation marketplace (after legal review) |

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| AI costs exceed plan | Quotas, budget caps, cheaper models for drafts, caching of template prompts, monthly cost review per learner (target < ₹1,500) |
| AI grading is wrong or biased | Human approval on every grade; override sampling; rubric evidence quotes; appeal (re-review) flow |
| Facilitator quality varies | Calibration sessions, double-marking 10% of work, learner feedback per facilitator |
| Partner churn | Free briefs in the pilot, named reviewers, quarterly outcomes report |
| Data protection incident | Minimisation, encryption, access reviews, breach runbook, cyber insurance |
| Misleading marketing | CMS evidence rule, legal review of claims, publishing actual cohort outcomes |

## 12. Open questions

1. Final brand domain (`aiacademy.in` is assumed throughout; confirm ownership).
2. Will scholarships be needs-based only, or also merit-based?
3. Which partner companies are confirmed for the pilot briefs?
4. Revenue share percentage for the paid annotation track.
5. Is a minimum age of 18 acceptable for v1, which avoids the DPDP parental consent requirement?

## Appendix A: Definition of done (every feature)

- Acceptance criteria met and demoed
- Unit tests for business rules; integration test per endpoint; e2e test for each P0 flow
- Zod validation on inputs; authorisation tests for each role
- Accessibility check (axe, plus a keyboard pass)
- Logs, metrics and alerts in place
- Docs updated (OpenAPI, README, runbook)
- Security review for anything touching auth, payments, uploads or AI prompts
