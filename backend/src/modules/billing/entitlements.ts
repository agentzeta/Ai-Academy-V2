import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import type { PlanId } from "./plans.js";

/** Effective plan for a user right now: an active or trialing subscription, otherwise free. */
export async function currentPlan(userId: string): Promise<{ plan: PlanId; status: string; trialEndsAt?: Date | null; periodEnd?: Date | null }> {
  const now = new Date();
  const sub = await prisma.subscription.findFirst({
    where: { userId, OR: [{ status: "ACTIVE", currentPeriodEnd: { gt: now } }, { status: "TRIALING", trialEndsAt: { gt: now } }, { status: "PAST_DUE", graceEndsAt: { gt: now } }] },
    orderBy: { createdAt: "desc" }
  });
  if (!sub) return { plan: "free", status: "none" };
  return { plan: sub.plan as PlanId, status: sub.status.toLowerCase(), trialEndsAt: sub.trialEndsAt, periodEnd: sub.currentPeriodEnd };
}

const RANK: Record<PlanId, number> = { free: 0, pro: 1, teams: 1, cohort: 2, executive: 2 };

/** Route guard: requires at least the given plan. Responds 402 with an upgrade hint. */
export const requirePlan = (min: Exclude<PlanId, "free">) => async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new AppError(401, "UNAUTHORIZED", "Sign in to continue."));
  if (req.user.role !== "LEARNER") return next(); // staff and partners aren't gated by learner plans
  const { plan } = await currentPlan(req.user.id);
  if (RANK[plan] < RANK[min]) return next(new AppError(402, "UPGRADE_REQUIRED", "This is part of Pro. Start a 7-day free trial to unlock it."));
  next();
};
