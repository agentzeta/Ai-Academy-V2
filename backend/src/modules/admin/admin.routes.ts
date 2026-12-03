import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok, pageParams } from "../../lib/http.js";
import { audit } from "../../lib/audit.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { uuidParam, validate } from "../../middleware/validate.js";
import { status as keyStatus } from "../ai/keypool.js";

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole("ADMIN"));

adminRouter.get("/metrics", ah(async (_req, res) => {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [learners, active, leads, aiCost, overrides, openPrivacy] = await Promise.all([
    prisma.user.count({ where: { role: "LEARNER", status: "ACTIVE" } }),
    prisma.enrollment.count({ where: { status: "ACTIVE" } }),
    prisma.lead.count({ where: { createdAt: { gte: since } } }),
    prisma.llmUsage.aggregate({ _sum: { costUsdMicros: true }, where: { createdAt: { gte: since } } }),
    prisma.submission.aggregate({ _avg: { overrideDelta: true }, _count: { overrideDelta: true }, where: { reviewedAt: { gte: since } } }),
    prisma.privacyRequest.count({ where: { status: { in: ["open", "in_progress"] } } })
  ]);
  ok(res, { learners, activeEnrollments: active, leads30d: leads, aiCostUsd30d: Number(aiCost._sum.costUsdMicros ?? 0n) / 1e6, gradingOverride: { avgDelta: overrides._avg.overrideDelta, reviews: overrides._count.overrideDelta }, openPrivacyRequests: openPrivacy });
}));

adminRouter.get("/users", ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  const rows = await prisma.user.findMany({ skip, take, orderBy: { createdAt: "desc" }, select: { id: true, email: true, role: true, cmsRole: true, status: true, lastLoginAt: true, createdAt: true } });
  ok(res, rows, { page, limit });
}));

adminRouter.patch("/users/:id", validate({ params: uuidParam, body: z.object({ role: z.enum(["LEARNER", "WIZARD", "PARTNER", "ADMIN"]).optional(), cmsRole: z.enum(["NONE", "AUTHOR", "EDITOR", "PUBLISHER", "ADMIN"]).optional(), status: z.enum(["ACTIVE", "SUSPENDED"]).optional() }) }), ah(async (req, res) => {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: req.params.id }, select: { role: true, cmsRole: true, status: true } });
  const after = await prisma.user.update({ where: { id: req.params.id }, data: req.body, select: { id: true, role: true, cmsRole: true, status: true } });
  if (req.body.status === "SUSPENDED") await prisma.session.updateMany({ where: { userId: after.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(req, "admin.user.update", "user", after.id, { before, after });
  ok(res, after);
}));

adminRouter.get("/leads", ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  ok(res, await prisma.lead.findMany({ skip, take, orderBy: { createdAt: "desc" } }), { page, limit });
}));

/** Health of every API key (hashed IDs only). */
adminRouter.get("/ai/keys", ah(async (_req, res) => ok(res, await keyStatus())));
