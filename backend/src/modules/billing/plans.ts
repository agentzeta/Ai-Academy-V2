/** Plans and prices. Mirrors assets/js/plans.js on the website — change both together.
 *  Amounts are in minor units (cents / paise). INR amounts include 18% GST. */
export type PlanId = "free" | "pro" | "cohort" | "executive" | "teams";
export type Currency = "USD" | "INR";
export type Interval = "month" | "year";

export const TRIAL_DAYS = 7;

export const PLANS = {
  free:      { name: "Free", kind: "free" as const, dailyAiCalls: 10, modules: [1, 2] },
  pro:       { name: "Pro", kind: "subscription" as const, dailyAiCalls: 200, modules: "all" as const,
               price: { USD: { month: 1900, year: 14900 }, INR: { month: 99900, year: 799900 } } },
  cohort:    { name: "Career Cohort", kind: "once" as const, dailyAiCalls: 200, modules: "all" as const, includesProMonths: 12,
               price: { USD: { once: 79900, installment: 27900 }, INR: { once: 4999900, installment: 1749900 } } },
  executive: { name: "Executive", kind: "once" as const, dailyAiCalls: 200, modules: "all" as const, includesProMonths: 12,
               price: { USD: { once: 199900 }, INR: { once: 12499900 } } },
  teams:     { name: "Teams", kind: "seat" as const, dailyAiCalls: 200, modules: "all" as const, minSeats: 5,
               price: { USD: { month: 3900, year: 2900 }, INR: { month: 199900, year: 149900 } } }
} as const;

/** Small-business services (INR, GST extra). */
export const SERVICES = {
  consultation: { name: "Discovery consultation", INR: 2500000, USD: 29900, creditableToward: "starter", creditWindowDays: 30 },
  starter:      { name: "AI Starter package", INR: 10000000, USD: 119900, builds: 2 },
  extraBuild:   { name: "Extra build", INR: 4000000, USD: 47900 },
  care:         { name: "Care plan (monthly)", INR: 1500000, USD: 17900 }
} as const;

export const PAID_PLANS: PlanId[] = ["pro", "cohort", "executive", "teams"];
export const dailyLimit = (plan: PlanId) => PLANS[plan].dailyAiCalls;
