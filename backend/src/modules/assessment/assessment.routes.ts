import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ah, ok, pageParams } from "../../lib/http.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { audit } from "../../lib/audit.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { uuidParam, validate } from "../../middleware/validate.js";
import { jobs } from "../../jobs/index.js";
import { issueCredential, publicJwk } from "../credentials/credentials.js";

export const assessmentRouter = Router();

/** Public credential verification */
assessmentRouter.get("/credentials/:hash", validate({ params: z.object({ hash: z.string().regex(/^[a-f0-9]{64}$/) }) }), ah(async (req, res) => {
  const a = await prisma.portfolioArtifact.findUnique({ where: { credentialHash: req.params.hash } });
  if (!a?.credential) throw notFound("That credential");
  ok(res, { credential: a.credential, issuerKey: publicJwk(), status: "valid" });
}));

assessmentRouter.use(authenticate);

const attachment = z.object({ key: z.string().max(300), name: z.string().max(200), size: z.number().int().max(25 * 1024 * 1024), mime: z.string().max(100) });

assessmentRouter.post("/assignments/:id/submit", requireRole("LEARNER"), validate({ params: uuidParam, body: z.object({ body: z.string().trim().min(1, "Add your work before submitting.").max(50_000), attachments: z.array(attachment).max(10).default([]) }) }), ah(async (req, res) => {
  const a = await prisma.assignment.findUnique({ where: { id: req.params.id } });
  if (!a) throw notFound("That assignment");
  const existing = await prisma.submission.findFirst({ where: { assignmentId: a.id, authorId: req.user!.id, status: { in: ["SUBMITTED", "AI_REVIEWED"] } } });
  if (existing) throw badRequest("You already have a submission waiting for review. You can edit it after feedback.");
  const s = await prisma.submission.create({ data: { assignmentId: a.id, authorId: req.user!.id, body: req.body.body, attachments: req.body.attachments, status: "SUBMITTED", submittedAt: new Date() } });
  await jobs.gradeSubmission(s.id);
  ok(res, s, undefined, 201);
}));

assessmentRouter.get("/submissions", ah(async (req, res) => ok(res, await prisma.submission.findMany({ where: { authorId: req.user!.id }, orderBy: { createdAt: "desc" }, select: { id: true, status: true, finalScore: true, feedback: true, submittedAt: true, reviewedAt: true, assignment: { select: { title: true, moduleNumber: true } } } }))));

assessmentRouter.post("/submissions/:id/rereview", validate({ params: uuidParam, body: z.object({ reason: z.string().trim().min(10, "Say what you'd like looked at again.").max(2000) }) }), ah(async (req, res) => {
  const s = await prisma.submission.findFirst({ where: { id: req.params.id, authorId: req.user!.id, status: { in: ["APPROVED", "CHANGES_REQUESTED"] } } });
  if (!s) throw notFound("That reviewed submission");
  ok(res, await prisma.submission.update({ where: { id: s.id }, data: { status: "REREVIEW_REQUESTED", feedback: `${s.feedback ?? ""}\n\n[Re-review requested] ${req.body.reason}` } }));
}));

/* Facilitator queue — only submissions from cohorts they facilitate */
assessmentRouter.get("/review/queue", requireRole("WIZARD"), ah(async (req, res) => {
  const { skip, take } = pageParams(req.query);
  const rows = await prisma.submission.findMany({
    where: { status: { in: ["AI_REVIEWED", "REREVIEW_REQUESTED", "SUBMITTED"] }, author: { enrollments: { some: { cohort: { wizardId: req.user!.role === "ADMIN" ? undefined : req.user!.id } } } } },
    include: { assignment: { select: { title: true, moduleNumber: true, rubric: true } }, author: { select: { profile: { select: { firstName: true, lastName: true } } } } },
    orderBy: { submittedAt: "asc" }, skip, take
  });
  ok(res, rows);
}));

const reviewBody = z.object({ decision: z.enum(["approve", "request_changes"]), finalScore: z.number().int().min(0).max(100), feedback: z.string().trim().min(20, "Feedback should be at least a couple of sentences.").max(10_000), skills: z.array(z.string().max(60)).max(10).default([]) });

assessmentRouter.post("/review/:id", requireRole("WIZARD"), validate({ params: uuidParam, body: reviewBody }), ah(async (req, res) => {
  const s = await prisma.submission.findUnique({ where: { id: req.params.id }, include: { assignment: true, author: { include: { profile: true, enrollments: { include: { cohort: true } } } } } });
  if (!s) throw notFound("That submission");
  if (req.user!.role !== "ADMIN" && !s.author.enrollments.some(e => e.cohort?.wizardId === req.user!.id)) throw forbidden("You can only review learners in your cohorts.");
  const b = req.body as z.infer<typeof reviewBody>;
  const status = b.decision === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.submission.update({ where: { id: s.id }, data: { status, finalScore: b.finalScore, feedback: b.feedback, reviewerId: req.user!.id, reviewedAt: new Date(), overrideDelta: s.aiScore != null ? b.finalScore - s.aiScore : null } });
    if (status === "APPROVED") {
      const { credential, hash } = issueCredential({ learnerSlug: s.author.profile?.publicSlug ?? s.authorId, artifactTitle: s.assignment.title, moduleNumber: s.assignment.moduleNumber, skills: b.skills, reviewedBy: req.user!.email });
      await tx.portfolioArtifact.upsert({ where: { submissionId: s.id }, create: { userId: s.authorId, submissionId: s.id, moduleNumber: s.assignment.moduleNumber, title: s.assignment.title, summary: b.feedback.slice(0, 280), skills: b.skills, credential: credential as Prisma.InputJsonValue, credentialHash: hash }, update: { credential: credential as Prisma.InputJsonValue, credentialHash: hash, skills: b.skills } });
    }
    await audit(req, `review.${b.decision}`, "submission", s.id, { before: { aiScore: s.aiScore }, after: { finalScore: b.finalScore } }, tx);
    return u;
  });
  await jobs.email("feedback-ready", { submissionId: s.id });
  ok(res, updated);
}));
