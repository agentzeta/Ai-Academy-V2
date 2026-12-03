import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { redactPII, sha256 } from "../../lib/crypto.js";
import { AppError, badRequest, forbidden } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { authenticate } from "../../middleware/auth.js";
import { aiLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { queues } from "../../workers/queues.js";
import { currentPlan } from "../billing/entitlements.js";
import { complete, MODELS, reserveQuota, stream, usageToday, type ModelAlias } from "./gateway.js";
import { screenInput } from "./moderation.js";
import { LANGUAGES, PLAYGROUND_SYSTEM, TEMPLATES, TUTOR_MODES, tutorSystem, wrapLearner, type Lang, type TutorMode } from "./prompts.js";

export const aiRouter = Router();
aiRouter.use(authenticate, aiLimiter);

async function learnerContext(userId: string) {
  const enr = await prisma.enrollment.findFirst({ where: { userId, status: "ACTIVE" }, include: { cohort: true }, orderBy: { createdAt: "desc" } });
  const profile = await prisma.profile.findUnique({ where: { userId } });
  const { plan } = await currentPlan(userId);
  return { plan, cohortId: enr?.cohortId ?? undefined, wizardId: enr?.cohort?.wizardId ?? undefined, firstName: profile?.firstName ?? "there" };
}

const chatBody = z.object({
  message: z.string().trim().min(1, "Write a message first.").max(8000),
  mode: z.enum(Object.keys(TUTOR_MODES) as [TutorMode, ...TutorMode[]]).default("SOCRATIC"),
  language: z.enum(Object.keys(LANGUAGES) as [Lang, ...Lang[]]).default("en"),
  conversationId: z.string().uuid().optional(),
  context: z.object({ moduleId: z.coerce.number().int().min(1).max(50).optional() }).default({})
});

/** POST /ai/chat — tutor. Streams Server-Sent Events when the client sends Accept: text/event-stream. */
aiRouter.post("/chat", validate({ body: chatBody }), ah(async (req, res) => {
  const u = req.user!; const body = req.body as z.infer<typeof chatBody>;
  const ctx = await learnerContext(u.id);

  const screen = screenInput(body.message);
  if (screen.action === "reject") throw badRequest(screen.message);
  if (screen.action === "crisis") {
    if (ctx.wizardId) await queues.email.add("wellbeing-checkin", { toUserId: ctx.wizardId, learnerId: u.id }, { removeOnComplete: true });
    logger.warn({ userId: u.id }, "tutor crisis path triggered");
    return ok(res, { reply: screen.reply, mode: body.mode, crisis: true });
  }

  await reserveQuota(u.id, ctx.plan);
  const mod = body.context.moduleId ? await prisma.module.findUnique({ where: { number: body.context.moduleId } }) : null;

  const convo = body.conversationId
    ? await prisma.conversation.findFirst({ where: { id: body.conversationId, userId: u.id }, include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } } })
    : null;
  if (body.conversationId && !convo) throw forbidden("That conversation isn't yours.");
  const conversation = convo ?? await prisma.conversation.create({ data: { userId: u.id, kind: "tutor", mode: body.mode, language: body.language, moduleNumber: mod?.number }, include: { messages: true } });

  const history = conversation.messages.map(m => ({ role: m.role as "user" | "assistant", content: m.role === "user" ? wrapLearner(m.content) : m.content }));
  const system = tutorSystem({ firstName: ctx.firstName, mode: body.mode, language: body.language, module: mod ? { number: mod.number, title: mod.title, objectives: mod.objectives } : undefined });
  const messages = [...history, { role: "user" as const, content: wrapLearner(body.message) }];
  const meta = { userId: u.id, cohortId: ctx.cohortId, purpose: "tutor" as const, modelOverride: undefined };

  const save = (reply: string, model: string) => prisma.message.createMany({ data: [
    { conversationId: conversation.id, role: "user", content: redactPII(body.message) },
    { conversationId: conversation.id, role: "assistant", content: redactPII(reply), model }
  ] });

  if (req.accepts(["application/json", "text/event-stream"]) === "text/event-stream") {
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    let full = "";
    try {
      for await (const delta of stream("claude", { system, messages, maxTokens: 700, temperature: 0.5 }, { ...meta, modelOverride: env.MODEL_TUTOR })) {
        full += delta; res.write(`event: delta\ndata: ${JSON.stringify({ text: delta })}\n\n`);
      }
      await save(full, env.MODEL_TUTOR);
      res.write(`event: done\ndata: ${JSON.stringify({ conversationId: conversation.id })}\n\n`);
    } catch (err) {
      logger.error({ err }, "tutor stream failed");
      res.write(`event: error\ndata: ${JSON.stringify({ message: "The tutor stopped responding. Try sending your message again." })}\n\n`);
    }
    return res.end();
  }

  const r = await complete("claude", { system, messages, maxTokens: 700, temperature: 0.5 }, { ...meta, allowFallback: true, modelOverride: env.MODEL_TUTOR });
  await save(r.text, r.model);
  ok(res, { reply: r.text, mode: body.mode, conversationId: conversation.id, model: MODELS[r.alias].label, tokens: { input: r.inputTokens, output: r.outputTokens } });
}));

const aliases = Object.keys(MODELS) as [ModelAlias, ...ModelAlias[]];

/** POST /ai/compare — same prompt across up to three models, in parallel. */
aiRouter.post("/compare", validate({ body: z.object({ prompt: z.string().trim().min(1, "Write a prompt first.").max(8000), models: z.array(z.enum(aliases)).min(1, "Select at least one model.").max(3) }) }), ah(async (req, res) => {
  const u = req.user!; const { prompt, models } = req.body as { prompt: string; models: ModelAlias[] };
  const screen = screenInput(prompt);
  if (screen.action === "reject") throw badRequest(screen.message);
  if (screen.action === "crisis") return ok(res, { results: [], crisis: true, reply: screen.reply });
  const ctx = await learnerContext(u.id);
  if (ctx.plan === "free" && models.some(m => m !== "claude")) throw new AppError(402, "UPGRADE_REQUIRED", "Comparing GPT and Gemini side by side is part of Pro. Start a 7-day free trial to unlock it.");
  const quota = await reserveQuota(u.id, ctx.plan, models.length);
  const results = await Promise.all([...new Set(models)].map(async (m) => {
    try {
      const r = await complete(m, { system: PLAYGROUND_SYSTEM, messages: [{ role: "user", content: prompt }], maxTokens: 800 }, { userId: u.id, cohortId: ctx.cohortId, purpose: "playground" });
      return { model: m, label: MODELS[m].label, output: r.text, latencyMs: r.latencyMs, tokens: { input: r.inputTokens, output: r.outputTokens } };
    } catch (err) {
      return { model: m, label: MODELS[m].label, output: null, error: (err as Error).message };
    }
  }));
  ok(res, { results }, { quota });
}));

/** POST /ai/rate — learner picks the best output. Stored for learning; exported only with research consent. */
aiRouter.post("/rate", validate({ body: z.object({ prompt: z.string().max(8000), preferred: z.enum(aliases), compared: z.array(z.enum(aliases)).min(2).max(3), reason: z.string().max(1000).optional() }) }), ah(async (req, res) => {
  const b = req.body;
  await prisma.preferenceRating.create({ data: { userId: req.user!.id, promptHash: sha256(b.prompt), prompt: redactPII(b.prompt), compared: b.compared, preferred: b.preferred, reason: b.reason ? redactPII(b.reason) : undefined } });
  ok(res, { saved: true }, undefined, 201);
}));

aiRouter.get("/usage", ah(async (req, res) => {
  const ctx = await learnerContext(req.user!.id);
  ok(res, { ...(await usageToday(req.user!.id, ctx.plan)), plan: ctx.plan, resetsAt: "00:00 IST" });
}));

aiRouter.get("/templates", (_req, res) => ok(res, TEMPLATES));
