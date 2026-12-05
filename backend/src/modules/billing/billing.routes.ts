import { Router, json, raw } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { audit } from "../../lib/audit.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { authenticate } from "../../middleware/auth.js";
import { formLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { queues } from "../../workers/queues.js";
import { currentPlan } from "./entitlements.js";
import { PLANS, SERVICES, TRIAL_DAYS, type Currency } from "./plans.js";
import * as rzp from "./razorpay.js";

export const billingRouter = Router();
const DAY = 86_400_000;

/** Currency follows the billing country, so INR pricing is only available to Indian billing addresses. */
const currencyFor = (country: string): Currency => (country === "IN" ? "INR" : "USD");
const planEnv = (key: string) => {
  const v = process.env[key];
  if (!v) throw badRequest(`Billing isn't fully set up: ${key} is missing. See docs/PAYMENTS.md.`);
  return v;
};

/* ───────────── Webhook (raw body; mounted before express.json) ───────────── */
billingRouter.post("/webhooks/razorpay", raw({ type: "application/json", limit: "1mb" }), ah(async (req, res) => {
  if (!rzp.verifyWebhook(req.body as Buffer, req.get("x-razorpay-signature") ?? "")) {
    logger.warn("razorpay webhook signature mismatch");
    return res.status(400).json({ success: false, error: { code: "BAD_SIGNATURE", message: "Invalid signature." } });
  }
  const eventId = req.get("x-razorpay-event-id"); if (!eventId) throw badRequest("Missing event id.");
  if (await prisma.webhookEvent.findUnique({ where: { id: eventId } })) return ok(res, { duplicate: true });

  type Ent<T> = { entity: T } | undefined;
  const ev = JSON.parse((req.body as Buffer).toString("utf8")) as { event: string; payload: { payment?: Ent<{ id: string; order_id?: string; amount: number; currency: string }>; subscription?: Ent<{ id: string; status: string; current_end?: number; notes?: Record<string, string> }> } };
  const pay = ev.payload.payment?.entity, sub = ev.payload.subscription?.entity;

  await prisma.$transaction(async (tx) => {
    await tx.webhookEvent.create({ data: { id: eventId, source: "razorpay" } });
    if (ev.event === "payment.captured" && pay?.order_id) {
      const p = await tx.payment.findUnique({ where: { razorpayOrderId: pay.order_id } });
      if (!p || p.status === "paid") return;
      if (p.amountMinor !== pay.amount || p.currency !== pay.currency) {
        // Never grant access on a mismatch. Record it for finance review and acknowledge, so the provider stops retrying.
        await tx.payment.update({ where: { id: p.id }, data: { status: "mismatch", razorpayPaymentId: pay.id, raw: ev as unknown as Prisma.InputJsonValue } });
        logger.error({ paymentId: p.id, expected: [p.amountMinor, p.currency], got: [pay.amount, pay.currency] }, "payment amount mismatch");
        return;
      }
      await tx.payment.update({ where: { id: p.id }, data: { status: "paid", razorpayPaymentId: pay.id, raw: ev as unknown as Prisma.InputJsonValue } });
      if (p.enrollmentId) await tx.enrollment.update({ where: { id: p.enrollmentId }, data: { status: "ACTIVE" } });
      if (p.userId && (p.item === "cohort" || p.item === "executive"))
        await tx.subscription.create({ data: { userId: p.userId, plan: p.item, currency: p.currency, status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 365 * DAY) } });
    }
    if (sub) {
      const s = await tx.subscription.findUnique({ where: { razorpaySubscriptionId: sub.id } });
      if (!s) return;
      const periodEnd = sub.current_end ? new Date(sub.current_end * 1000) : undefined;
      const map: Record<string, Prisma.SubscriptionUpdateInput> = {
        "subscription.activated": { status: "ACTIVE", currentPeriodEnd: periodEnd },
        "subscription.charged": { status: "ACTIVE", currentPeriodEnd: periodEnd, graceEndsAt: null },
        "subscription.pending": { status: "PAST_DUE", graceEndsAt: new Date(Date.now() + 3 * DAY) },
        "subscription.halted": { status: "PAST_DUE", graceEndsAt: new Date() },
        "subscription.cancelled": { status: "CANCELLED" },
        "subscription.completed": { status: "EXPIRED" }
      };
      if (map[ev.event]) await tx.subscription.update({ where: { id: s.id }, data: map[ev.event]! });
    }
  });
  if (ev.event === "payment.captured") await queues.email.add("payment-receipt", { orderId: pay?.order_id });
  if (ev.event === "subscription.pending") await queues.email.add("payment-retry", { subscriptionId: sub?.id });
  ok(res, { received: true });
}));

const body = json({ limit: "32kb" }); // scoped per route: a router-level parser would cap every /api/v1 request

/* ───────────── Public catalogue ───────────── */
billingRouter.get("/billing/plans", (_req, res) => { res.set("Cache-Control", "public, max-age=300"); ok(res, { plans: PLANS, services: SERVICES, trialDays: TRIAL_DAYS }); });

/* ───────────── Signed-in billing ───────────── */
billingRouter.get("/billing/me", authenticate, ah(async (req, res) => {
  const [plan, payments] = await Promise.all([currentPlan(req.user!.id), prisma.payment.findMany({ where: { userId: req.user!.id, status: "paid" }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, item: true, currency: true, amountMinor: true, invoiceNumber: true, createdAt: true } })]);
  ok(res, { ...plan, invoices: payments });
}));

/** 7-day Pro trial, no card. One per person. */
billingRouter.post("/billing/trial", body, authenticate, ah(async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (user.hadTrial) throw conflict("You've already used your free trial. Choose Pro to keep going.");
  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * DAY);
  const [sub] = await prisma.$transaction([
    prisma.subscription.create({ data: { userId: user.id, plan: "pro", status: "TRIALING", trialEndsAt } }),
    prisma.user.update({ where: { id: user.id }, data: { hadTrial: true } })
  ]);
  await queues.email.add("trial-ending", { userId: user.id }, { delay: (TRIAL_DAYS - 2) * DAY });
  await audit(req, "billing.trial.start", "subscription", sub.id);
  ok(res, { plan: "pro", status: "trialing", trialEndsAt }, undefined, 201);
}));

const checkoutBody = z.object({
  plan: z.enum(["pro", "cohort", "executive"]),
  interval: z.enum(["month", "year"]).default("month"),
  installments: z.boolean().default(false),
  country: z.string().length(2).or(z.literal("OTHER")),
  gstin: z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "That GSTIN doesn't look right. It has 15 characters, like 22AAAAA0000A1Z5.").optional()
});

/** Starts checkout. Returns an order (one-time) or a subscription (Pro, instalments) for Razorpay Checkout. */
billingRouter.post("/billing/checkout", body, authenticate, validate({ body: checkoutBody }), ah(async (req, res) => {
  const b = req.body as z.infer<typeof checkoutBody>; const userId = req.user!.id;
  const currency = currencyFor(b.country);
  const notes = { userId, plan: b.plan, currency };

  if (b.plan === "pro" || b.installments) {
    if (b.installments && b.plan !== "cohort") throw badRequest("Instalments are available for the Career Cohort only.");
    const key = b.plan === "pro" ? `RAZORPAY_PLAN_PRO_${b.interval.toUpperCase()}_${currency}` : `RAZORPAY_PLAN_COHORT_INSTALLMENT_${currency}`;
    const total = b.plan === "pro" ? (b.interval === "year" ? 10 : 120) : 3;
    const s = await rzp.createSubscription({ plan_id: planEnv(key), total_count: total, customer_notify: 1, notes });
    const row = await prisma.subscription.create({ data: { userId, plan: b.plan, interval: b.plan === "pro" ? b.interval : "installment", currency, status: "PENDING", razorpaySubscriptionId: s.id } });
    await audit(req, "billing.checkout.subscription", "subscription", row.id, { after: { plan: b.plan, currency } });
    return ok(res, { subscriptionId: s.id, keyId: env.RAZORPAY_KEY_ID, currency }, undefined, 201);
  }

  const amount = PLANS[b.plan].price[currency].once;
  const order = await rzp.createOrder({ amount, currency, receipt: `${b.plan}-${userId.slice(0, 8)}-${Date.now()}`.slice(0, 40), notes });
  await prisma.payment.create({ data: { userId, kind: "program", item: b.plan, currency, razorpayOrderId: order.id, amountMinor: order.amount, billingCountry: b.country, gstin: b.gstin } });
  ok(res, { orderId: order.id, amount: order.amount, currency, keyId: env.RAZORPAY_KEY_ID }, undefined, 201);
}));

billingRouter.post("/billing/cancel", body, authenticate, ah(async (req, res) => {
  const s = await prisma.subscription.findFirst({ where: { userId: req.user!.id, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } }, orderBy: { createdAt: "desc" } });
  if (!s) throw notFound("An active subscription");
  if (s.razorpaySubscriptionId) await rzp.cancelSubscription(s.razorpaySubscriptionId, true);
  const updated = await prisma.subscription.update({ where: { id: s.id }, data: s.status === "TRIALING" ? { status: "CANCELLED" } : { cancelAtPeriodEnd: true } });
  await audit(req, "billing.cancel", "subscription", s.id);
  ok(res, { status: updated.status.toLowerCase(), cancelAtPeriodEnd: updated.cancelAtPeriodEnd, accessUntil: updated.currentPeriodEnd ?? updated.trialEndsAt });
}));

/** Small business: pay for the discovery consultation (credited toward the Starter package within 30 days). */
billingRouter.post("/billing/services/:service", body, formLimiter, authenticate, validate({ params: z.object({ service: z.enum(["consultation", "starter", "extraBuild"]) }), body: z.object({ country: z.string().length(2).or(z.literal("OTHER")), gstin: checkoutBody.shape.gstin }) }), ah(async (req, res) => {
  const svc = SERVICES[req.params.service as keyof typeof SERVICES]; const currency = currencyFor(req.body.country);
  let amount = Math.round(svc[currency] * (currency === "INR" ? 1.18 : 1)); // GST added for INR services
  if (req.params.service === "starter") {
    const credit = await prisma.payment.findFirst({ where: { userId: req.user!.id, item: "consultation", status: "paid", createdAt: { gt: new Date(Date.now() - SERVICES.consultation.creditWindowDays * DAY) } } });
    if (credit) amount -= credit.amountMinor;
  }
  const order = await rzp.createOrder({ amount, currency, receipt: `${req.params.service}-${Date.now()}`, notes: { userId: req.user!.id, service: req.params.service! } });
  await prisma.payment.create({ data: { userId: req.user!.id, kind: "service", item: req.params.service!, currency, razorpayOrderId: order.id, amountMinor: amount, billingCountry: req.body.country, gstin: req.body.gstin } });
  ok(res, { orderId: order.id, amount, currency, keyId: env.RAZORPAY_KEY_ID }, undefined, 201);
}));
