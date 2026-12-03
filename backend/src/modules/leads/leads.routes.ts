import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { sha256 } from "../../lib/crypto.js";
import { formLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { queues } from "../../workers/queues.js";

export const leadsRouter = Router();

const body = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,16}$/, "Enter a phone number with country code.").optional().or(z.literal("")),
  company: z.string().trim().max(160).optional(),
  program: z.enum(["pro", "cohort", "executive", "partner", "smb", "foundation", "full"]),
  interest: z.enum(["check", "consultation", "starter"]).optional(),
  builds: z.string().max(300).optional(),
  size: z.string().max(40).optional(),
  background: z.string().trim().min(20, "Tell us a little more — at least 20 characters.").max(3000),
  consent: z.literal("yes", { errorMap: () => ({ message: "Consent is required to process your application." }) }),
  source: z.string().max(40).default("website"),
  utm: z.record(z.string().max(200)).default({}),
  website: z.string().max(0).optional() // honeypot: must be empty
}).strict();

/** POST /leads — public application / partner enquiry form. */
leadsRouter.post("/", formLimiter, validate({ body }), ah(async (req, res) => {
  const b = req.body as z.infer<typeof body>;
  const lead = await prisma.lead.create({
    data: { name: b.name, email: b.email, phone: b.phone || null, company: b.company, program: b.program, interest: b.interest, details: { builds: b.builds, size: b.size }, background: b.background, source: b.source, utm: b.utm, consentAt: new Date(), ipHash: req.ip ? sha256(req.ip).slice(0, 16) : null }
  });
  await queues.email.add("lead-received", { leadId: lead.id });
  ok(res, { id: lead.id, status: "received" }, undefined, 201);
}));
