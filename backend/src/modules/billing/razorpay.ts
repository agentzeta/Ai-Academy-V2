import { createHmac } from "node:crypto";
import { env } from "../../config/env.js";
import { safeEqual } from "../../lib/crypto.js";
import { unavailable } from "../../lib/errors.js";

/** Minimal Razorpay REST client (orders, subscriptions, cancellation) and signature checks. */
const BASE = "https://api.razorpay.com/v1";

async function call<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw unavailable("Payments aren't configured.");
  const r = await fetch(BASE + path, {
    method, headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64") },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) throw unavailable("We couldn't reach the payment provider. Try again in a minute.");
  return r.json() as Promise<T>;
}

export const createOrder = (p: { amount: number; currency: "INR" | "USD"; receipt: string; notes: Record<string, string> }) =>
  call<{ id: string; amount: number; currency: string }>("/orders", p);

/** Plan IDs are created once in the Razorpay dashboard and supplied via env (see docs/PAYMENTS.md). */
export const createSubscription = (p: { plan_id: string; total_count: number; customer_notify: 0 | 1; notes: Record<string, string>; start_at?: number }) =>
  call<{ id: string; status: string; short_url?: string }>("/subscriptions", p);

export const cancelSubscription = (id: string, atCycleEnd: boolean) =>
  call<{ id: string; status: string }>(`/subscriptions/${id}/cancel`, { cancel_at_cycle_end: atCycleEnd ? 1 : 0 });

export function verifyWebhook(rawBody: Buffer, signature: string) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) return false;
  const expected = createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  return safeEqual(signature, expected);
}

/** Checkout handler signature (client-side success callback) for orders. */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  const expected = createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(signature, expected);
}
