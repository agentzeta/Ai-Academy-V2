# Code review: December 2026

A critical pass over the website, app, CMS and backend, with what was fixed in this change and what remains.

## How it was checked

| Check | Result |
|---|---|
| Automated page audit (`tools/audit_pages.py`: every page in a headless browser) for script errors, CSP violations, duplicate IDs, unlabelled controls, images without alt text, and broken internal links | 15 pages, all clean |
| Interactive flows under the new CSP: quiz, tutor demo, package builder, sign-in, reader, checkout, Ask any model, playground, CMS editor | No violations or errors |
| 46-screen visual regression (screenshots of every page and app view) | No page errors |
| Backend syntax check of every `.ts` file | Passes |
| Pure-logic tests run directly with Node: CMS workflow, job matching, price parity between website and API, key-pool rotation | Pass |
| Backend type-check, Vitest suite, Docker build | **Not run here** (package installs are blocked in this workspace). They run in GitHub Actions once the account's billing lock is cleared. |

## Fixed in this change

### Backend: bugs

| # | Problem | Impact | Fix |
|---|---|---|---|
| 1 | The billing router installed a 32 KB JSON parser for **every** `/api/v1` request | Any CMS entry over 32 KB, and other large bodies, were rejected | Parser scoped to the billing routes only |
| 2 | Disallowed CORS origins raised an error | Logged as 500 "unhandled error" and alert noise | Disallowed origins now simply get no CORS headers |
| 3 | `audit()` swallowed errors even inside a transaction | In Postgres a failed statement aborts the transaction, so later writes failed confusingly | Errors inside a transaction now propagate and roll back cleanly |
| 4 | The login handler spread the Express `Request` into a plain object to audit it | Lost `req.ip` and other getters, so audit rows had no IP or request ID | Sets `req.user` and passes the real request |
| 5 | Refresh cookie was `SameSite=Strict` in production | The site on `github.io` calling an API on another domain never sends the cookie, so users were signed out every 15 minutes | New `COOKIE_SAMESITE` setting (`strict`, `lax` or `none`); `none` forces `Secure` |
| 6 | API read `assets/data/*.json` via a relative path outside `backend/` | The Docker image (built from `backend/`) didn't contain the files, so the resources route and seed crashed in production | `DATA_DIR` setting; image built from repo root and copies the catalogues to `/app/data` |
| 7 | OpenAI and Google providers read only `OPENAI_API_KEY` / `GOOGLE_AI_API_KEY` | Keys set in the new multi-key lists were ignored, so those providers silently disappeared | All three providers rotate through their key lists |
| 8 | The Anthropic provider used an unsafe type cast to rotate keys | Fragile; would break on SDK upgrades | Rewritten with plain round-robin clients |
| 9 | Webhook amount or currency mismatch threw inside the transaction | Razorpay retried the webhook indefinitely | Payment marked `mismatch`, error logged for finance, webhook acknowledged; access is never granted |
| 10 | The seed still created v1 programmes at old prices | Admin views showed wrong programmes | Seed matches the v2 catalogue |

### Website, app and CMS

| # | Problem | Fix |
|---|---|---|
| 11 | No Content Security Policy (GitHub Pages can't set headers) | `<meta http-equiv="Content-Security-Policy">` on every page: scripts only from this site and Razorpay Checkout, frames only YouTube (privacy mode) and Razorpay, connections only to this site, OpenRouter and the API; plus a referrer policy |
| 12 | Inline scripts and an inline `onclick` blocked a strict CSP | Moved to `assets/js/login.js`, `reader.js` and `small-business.js` |
| 13 | CMS live mode sent saves without `version` | Every live save failed validation | Sends `version`; maps API statuses and notes to the UI; revision restore calls the API |
| 14 | Razorpay Checkout script was never loaded | Live checkout would fail | Loaded on demand when payment starts |
| 15 | Google/Microsoft sign-in buttons pretended to work in live mode | People would be sent to a route that doesn't exist | In live mode they say plainly that email sign-in is available; demo mode unchanged |
| 16 | Learning-materials pages say links are "checked monthly" with no mechanism | `tools/check-links.mjs` plus a monthly workflow that opens an issue listing broken links |
| 17 | No FAQ structured data | FAQ sections now emit `FAQPage` JSON-LD automatically, eligible for rich results |
| 18 | Dependabot opened many single-package PRs, including risky major upgrades | Monthly, grouped, minor and patch only; major upgrades are done by hand |

## Still open (recommended next)

1. **Run the backend for real.** Clear the GitHub billing lock so CI can type-check, test and build the image. Expect a handful of type errors on first compile, since this code hasn't been compiled yet.
2. **Social sign-in** (Google, Microsoft): not implemented in the API. The buttons now say so in live mode.
3. **Email delivery** is a stub in `workers/index.ts`; connect SES or SendGrid and add templates for receipts, trial reminders and feedback.
4. **Integration tests** for the auth, billing webhook and CMS routes against Postgres and Redis (CI already starts both services).
5. **HTTP security headers** like `frame-ancestors` and HSTS can't be set on GitHub Pages. Put the site behind Cloudflare, or move to a host that supports headers, before taking payments at scale.
6. **Bot protection** on the public `/ask` and `/leads` endpoints (Cloudflare Turnstile) in addition to the current rate limits.
7. **Accessibility audit** with a screen reader (NVDA, VoiceOver); the automated checks pass, but they don't replace a manual pass.
