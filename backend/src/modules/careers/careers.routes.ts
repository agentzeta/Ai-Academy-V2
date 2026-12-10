import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok, pageParams } from "../../lib/http.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { uuidParam, validate } from "../../middleware/validate.js";
import { jobs } from "../../jobs/index.js";
import { score, WEIGHTS, type Candidate } from "./matching.js";

export const careersRouter = Router();
careersRouter.use(authenticate);

async function candidateOf(userId: string): Promise<Candidate> {
  const [profile, artifacts] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.portfolioArtifact.findMany({ where: { userId, credentialHash: { not: null } }, select: { skills: true } })
  ]);
  const prefs = (profile?.preferences ?? {}) as Partial<{ domains: string[]; openToRemote: boolean; relocate: boolean; expectedMinInr: number; workStyle: string[]; availableFrom: string }>;
  const skills: Record<string, number> = {};
  for (const a of artifacts) for (const s of a.skills) skills[s.toLowerCase()] = Math.min(100, (skills[s.toLowerCase()] ?? 40) + 15);
  return { skills, domains: prefs.domains ?? [], city: profile?.city ?? undefined, openToRemote: prefs.openToRemote ?? true, relocate: prefs.relocate ?? false, expectedMinInr: prefs.expectedMinInr, workStyle: prefs.workStyle ?? [], availableFrom: prefs.availableFrom ? new Date(prefs.availableFrom) : undefined };
}

/** GET /jobs — active jobs, scored for the signed-in learner. Company names are hidden until an introduction is accepted. */
careersRouter.get("/jobs", requireRole("LEARNER"), ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  const [jobs, c] = await Promise.all([prisma.jobPosting.findMany({ where: { status: "active", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, include: { company: { select: { industry: true, size: true } } }, skip, take }), candidateOf(req.user!.id)]);
  const items = jobs.map(j => ({ id: j.id, title: j.title, kind: j.kind, city: j.city, remote: j.remote, payMinInr: j.payMinInr, payMaxInr: j.payMaxInr, company: `${j.company.size ?? "A"} ${j.company.industry ?? ""} company`.trim(), match: score(c, { ...j, payMaxInr: j.payMaxInr ?? undefined, city: j.city ?? undefined, domain: j.domain ?? undefined, startsOn: j.startsOn ?? undefined, workStyle: [] }) }))
    .sort((a, b) => b.match.total - a.match.total);
  ok(res, items, { page, limit, weights: WEIGHTS });
}));

careersRouter.post("/jobs/:id/apply", requireRole("LEARNER"), validate({ params: uuidParam }), ah(async (req, res) => {
  const job = await prisma.jobPosting.findFirst({ where: { id: req.params.id, status: "active" } });
  if (!job) throw notFound("That opportunity");
  const m = score(await candidateOf(req.user!.id), { ...job, payMaxInr: job.payMaxInr ?? undefined, city: job.city ?? undefined, domain: job.domain ?? undefined, startsOn: job.startsOn ?? undefined, workStyle: [] });
  const app = await prisma.jobApplication.create({ data: { jobId: job.id, userId: req.user!.id, matchScore: m.total, matchBreakdown: m.breakdown } });
  await jobs.email("intro-requested", { applicationId: app.id });
  ok(res, app, undefined, 201);
}));

careersRouter.get("/applications", ah(async (req, res) => ok(res, await prisma.jobApplication.findMany({ where: { userId: req.user!.id }, include: { job: { select: { title: true, kind: true } } }, orderBy: { createdAt: "desc" } }))));

/** Partner: post a job */
careersRouter.post("/partner/jobs", requireRole("PARTNER"), validate({ body: z.object({ title: z.string().trim().min(3).max(150), description: z.string().trim().min(20).max(10000), kind: z.enum(["INTERNSHIP", "FULLTIME", "CONTRACT", "PROJECT"]), city: z.string().max(80).optional(), remote: z.boolean().default(false), payMinInr: z.number().int().min(0).optional(), payMaxInr: z.number().int().min(0).optional(), skills: z.array(z.string().max(60)).max(20).default([]), domain: z.string().max(60).optional(), startsOn: z.coerce.date().optional() }).refine(b => !b.payMinInr || !b.payMaxInr || b.payMaxInr >= b.payMinInr, { message: "Maximum pay must be at least the minimum.", path: ["payMaxInr"] }) }), ah(async (req, res) => {
  const me = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!me.companyId) throw forbidden("Your account isn't linked to a company yet. Contact partnerships.");
  const job = await prisma.jobPosting.create({ data: { ...req.body, companyId: me.companyId, status: "draft" } });
  await audit(req, "job.create", "job_posting", job.id);
  ok(res, job, undefined, 201);
}));

/** Partner: anonymised talent search over verified portfolios */
careersRouter.get("/partner/talent", requireRole("PARTNER"), validate({ query: z.object({ skills: z.string().max(300).optional(), city: z.string().max(80).optional(), page: z.coerce.number().optional(), limit: z.coerce.number().optional() }) }), ah(async (req, res) => {
  const { skip, take, page, limit } = pageParams(req.query);
  const wanted = String(req.query.skills ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const rows = await prisma.portfolioArtifact.groupBy({ by: ["userId"], where: { visibility: { in: ["partners", "public"] }, credentialHash: { not: null }, ...(wanted.length ? { skills: { hasSome: wanted } } : {}) }, _count: { _all: true }, orderBy: { _count: { userId: "desc" } }, skip, take });
  const profiles = await prisma.profile.findMany({ where: { userId: { in: rows.map(r => r.userId) }, ...(req.query.city ? { city: { equals: String(req.query.city), mode: "insensitive" } } : {}) }, select: { userId: true, publicSlug: true, city: true, headline: true, showName: true, firstName: true } });
  await audit(req, "talent.search", "portfolio", undefined, { after: { skills: wanted, city: req.query.city } });
  ok(res, profiles.map(p => ({ learner: p.showName ? p.firstName : p.publicSlug, city: p.city, headline: p.headline, verifiedPieces: rows.find(r => r.userId === p.userId)?._count._all ?? 0 })), { page, limit });
}));
