import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { audit } from "../../lib/audit.js";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { jobs } from "../../jobs/index.js";

/** DPDP Act 2023: itemised consent, withdrawal as easy as grant, access/correction/erasure/nomination/grievance. */
export const NOTICE_VERSION = "2026-12-03";
const PURPOSES = ["research_share", "paid_annotation", "indic_processing", "marketing_email"] as const;
const RESPONSE_DAYS = 30;

export const privacyRouter = Router();
privacyRouter.use(authenticate);

privacyRouter.get("/consents", ah(async (req, res) => {
  const rows = await prisma.consent.findMany({ where: { userId: req.user!.id, withdrawnAt: null } });
  ok(res, Object.fromEntries(PURPOSES.map(p => [p, rows.some(r => r.purpose === p)])), { noticeVersion: NOTICE_VERSION });
}));

privacyRouter.put("/consents/:purpose", validate({ params: z.object({ purpose: z.enum(PURPOSES) }), body: z.object({ granted: z.boolean() }) }), ah(async (req, res) => {
  const userId = req.user!.id; const purpose = req.params.purpose!;
  // paid annotation depends on research sharing
  const linked = purpose === "paid_annotation" && req.body.granted ? ["research_share", "paid_annotation"] : purpose === "research_share" && !req.body.granted ? ["research_share", "paid_annotation"] : [purpose];
  await prisma.$transaction(async (tx) => {
    for (const p of linked) {
      if (req.body.granted) {
        const active = await tx.consent.findFirst({ where: { userId, purpose: p, withdrawnAt: null } });
        if (!active) await tx.consent.create({ data: { userId, purpose: p, noticeVersion: NOTICE_VERSION } });
      } else await tx.consent.updateMany({ where: { userId, purpose: p, withdrawnAt: null }, data: { withdrawnAt: new Date() } });
    }
    await audit(req, req.body.granted ? "consent.grant" : "consent.withdraw", "consent", userId, { after: { purposes: linked } }, tx);
  });
  ok(res, { purposes: linked, granted: req.body.granted });
}));

privacyRouter.post("/requests", validate({ body: z.object({ kind: z.enum(["access", "correction", "erasure", "nomination", "grievance"]), details: z.string().trim().max(4000).optional() }) }), ah(async (req, res) => {
  const r = await prisma.privacyRequest.create({ data: { userId: req.user!.id, kind: req.body.kind, details: req.body.details, dueAt: new Date(Date.now() + RESPONSE_DAYS * 86_400_000) } });
  if (r.kind === "access") await jobs.email("data-export", { requestId: r.id, userId: req.user!.id });
  await audit(req, `privacy.${r.kind}`, "privacy_request", r.id);
  ok(res, { id: r.id, kind: r.kind, dueAt: r.dueAt, message: r.kind === "access" ? "We'll email a download link within 24 hours." : `We'll respond by ${r.dueAt.toLocaleDateString("en-IN", { dateStyle: "long" })}.` }, undefined, 201);
}));
