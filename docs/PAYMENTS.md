# Payments: USD list prices, INR checkout

Prices are listed in **USD**. Visitors with an Indian billing address pay in **INR** at prices set for the Indian market. Prices live in two files that must match: `assets/js/plans.js` on the website and `backend/src/modules/billing/plans.ts` in the API. The test `backend/tests/plans.test.ts` fails if they drift apart.

| Plan | USD | INR (incl. 18% GST) | How it's charged |
|---|---|---|---|
| Free | $0 | ₹0 | No payment |
| Pro | $19 a month or $149 a year | ₹999 a month or ₹7,999 a year | Subscription, after a 7-day trial with no card |
| Career Cohort | $799, or 3 × $279 | ₹49,999, or 3 × ₹17,499, or no-cost EMI | One-time order, or a 3-cycle subscription for instalments |
| Executive | $1,999 | ₹1,24,999 | One-time order |
| Teams | $39 a seat a month, $29 yearly | ₹1,999 or ₹1,499 a seat | Invoice or subscription, minimum 5 seats |
| Small business consultation | about $299 | ₹25,000 + GST | One-time order, credited toward the Starter package for 30 days |
| AI Starter package | about $1,199 | ₹1,00,000 + GST | One-time order, minus any consultation credit |

## Why Razorpay for both currencies

- **Stripe is invite-only for Indian businesses** (since May 2024), so a new India-registered company can't count on getting an account.
- **Razorpay** handles everything Indian learners expect: UPI, UPI AutoPay mandates for subscriptions, RuPay and other cards, net banking, no-cost EMI, and GST invoices. With **International Payments** enabled it also takes foreign cards in USD and settles in INR.
- **Alternative for USD subscriptions:** if Razorpay's international recurring payments don't cover your needs, use a merchant of record (for example Paddle or Lemon Squeezy) for USD only. They also handle sales tax and VAT abroad. The API's provider layer (`billing/razorpay.ts`) is isolated so a second provider can be added beside it.

## Enabling INR (and USD) payments: checklist

1. **Business setup.** Register the business (Pvt Ltd, LLP or proprietorship), with a current account, PAN and GSTIN.
2. **Create a Razorpay account** and complete KYC. Enable **Subscriptions**, **UPI AutoPay**, **EMI** and **International Payments** (they will ask for a website with pricing, refund and terms pages; this site has them).
3. **Create plans** in Razorpay → Subscriptions → Plans, and copy their IDs into the API's environment:
   `RAZORPAY_PLAN_PRO_MONTH_INR`, `RAZORPAY_PLAN_PRO_YEAR_INR`, `RAZORPAY_PLAN_PRO_MONTH_USD`, `RAZORPAY_PLAN_PRO_YEAR_USD`, `RAZORPAY_PLAN_COHORT_INSTALLMENT_INR`, `RAZORPAY_PLAN_COHORT_INSTALLMENT_USD`.
4. **Keys and webhook.** Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Add a webhook to `https://api.<your-domain>/api/v1/webhooks/razorpay` for `payment.captured`, `payment.failed` and all `subscription.*` events, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.
5. **Website.** Set `apiBase` in `assets/js/config.js`. The sign-up flow loads Razorpay Checkout on demand and opens it with the order or subscription the API returns. If your API isn't at `api.aiacademy.in`, add its origin to `connect-src` in the Content Security Policy (`CSP` in `tools/build_pages.py`, then run `python3 tools/build_pages.py`).
6. **Tax and invoices.** INR prices include 18% GST. Issue a GST invoice for each payment (Razorpay Invoices, or your accounting tool via the `payment.captured` webhook). For USD sales, export of services is generally zero-rated under a Letter of Undertaking; confirm this with your CA.
7. **Recurring-payment rules (RBI e-mandates).** Razorpay sends the pre-debit notification and handles extra authentication above the RBI limit. The app also emails a reminder before each renewal and two days before a trial ends.
8. **Test.** Use Razorpay test mode with a UPI test VPA and test cards, then make one small live payment.

## Rules the API enforces

- The currency follows the billing country (`IN` → INR, anything else → USD), so INR prices can't be bought from abroad.
- Webhooks are verified by HMAC over the raw body and processed once (`WebhookEvent` table).
- The order amount and currency are checked against the stored payment before access is granted.
- Each person gets one trial (`User.hadTrial`). Trials need no card and simply end, falling back to Free.
- Cohort and Executive purchases grant 12 months of Pro.
