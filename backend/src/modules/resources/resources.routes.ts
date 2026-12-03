import { Router } from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, ok } from "../../lib/http.js";
import { notFound } from "../../lib/errors.js";
import { authenticate, optionalAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { currentPlan } from "../billing/entitlements.js";

/** Learning materials. The catalogue ships with the site (assets/data/resources.json) and can be overridden from the CMS.
 *  We link to sources; Pro adds our study paths and notes. We never re-host third-party content. */
type Resource = { id: string; cat: string; title: string; provider: string; url: string; level: string; time: string; cost: string; tags: string[]; summary: string; embed?: string | null; pro: boolean; pop: number; path?: string | null };
const CATALOGUE: Resource[] = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../assets/data/resources.json", import.meta.url)), "utf8"));
const PER_PAGE = 12;

export const resourcesRouter = Router();

resourcesRouter.get("/resources", optionalAuth, validate({ query: z.object({ cat: z.enum(["courses", "books", "guides", "communities", "newsletters", "technical"]).default("courses"), q: z.string().max(100).optional(), page: z.coerce.number().int().min(1).default(1) }) }), ah(async (req, res) => {
  const isPro = req.user ? (await currentPlan(req.user.id)).plan !== "free" : false;
  const q = String(req.query.q ?? "").toLowerCase();
  const list = CATALOGUE.filter(r => r.cat === req.query.cat && (!q || `${r.title} ${r.provider} ${r.summary} ${r.tags.join(" ")}`.toLowerCase().includes(q))).sort((a, b) => b.pop - a.pop);
  const page = Number(req.query.page);
  const items = list.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(r => r.pro && !isPro ? { id: r.id, cat: r.cat, title: r.title, provider: r.provider, path: r.path, pro: true, locked: true } : { ...r, locked: false });
  res.set("Cache-Control", req.user ? "private, max-age=60" : "public, max-age=600");
  ok(res, items, { page, perPage: PER_PAGE, total: list.length });
}));

resourcesRouter.use(authenticate);

resourcesRouter.post("/resources/:id/progress", validate({ params: z.object({ id: z.string().max(20) }), body: z.object({ completed: z.boolean(), notes: z.string().max(20_000).optional() }) }), ah(async (req, res) => {
  const r = CATALOGUE.find(x => x.id === req.params.id); if (!r) throw notFound("That resource");
  const profile = await prisma.profile.findUnique({ where: { userId: req.user!.id } });
  const prefs = (profile?.preferences ?? {}) as { resources?: Record<string, { completed: boolean; notes?: string; at: string }> };
  const resources = { ...(prefs.resources ?? {}), [r.id]: { completed: req.body.completed, notes: req.body.notes, at: new Date().toISOString() } };
  await prisma.profile.update({ where: { userId: req.user!.id }, data: { preferences: { ...prefs, resources } } });
  ok(res, resources[r.id]);
}));
