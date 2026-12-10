import type { CmsEntry, CmsStatus, Prisma } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "../../lib/prisma.js";
import { audit } from "../../lib/audit.js";
import { AppError, badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import { jobs } from "../../jobs/index.js";
import { CONTENT_TYPES, publishBlockers, type ContentType } from "./content-types.js";
import { canEdit, canTransition, statusAfterEdit, type Action } from "./workflow.js";

type Seo = { title?: string; description?: string };

async function working(entry: CmsEntry) {
  if (!entry.workingRevisionId) return null;
  return prisma.cmsRevision.findUnique({ where: { id: entry.workingRevisionId } });
}

export async function createEntry(req: Request, input: { type: ContentType; locale: string; data: unknown; seo: Seo; evidenceUrl?: string; translationKey?: string }) {
  const data = CONTENT_TYPES[input.type].parse(input.data);
  const slug = "slug" in data ? (data.slug as string) : null;
  return prisma.$transaction(async (tx) => {
    const entry = await tx.cmsEntry.create({ data: { type: input.type, locale: input.locale, slug, createdById: req.user!.id, evidenceUrl: input.evidenceUrl, ...(input.translationKey ? { translationKey: input.translationKey } : {}) } });
    const rev = await tx.cmsRevision.create({ data: { entryId: entry.id, data: data as Prisma.InputJsonValue, seo: input.seo as Prisma.InputJsonValue, authorId: req.user!.id } });
    const out = await tx.cmsEntry.update({ where: { id: entry.id }, data: { workingRevisionId: rev.id } });
    await audit(req, "cms.create", "cms_entry", entry.id, { after: { type: input.type, title: (data as { title?: string }).title } }, tx);
    return out;
  });
}

export async function updateEntry(req: Request, id: string, input: { data: unknown; seo?: Seo; locale?: string; evidenceUrl?: string | null; version: number }) {
  const entry = await prisma.cmsEntry.findUnique({ where: { id } });
  if (!entry) throw notFound("That entry");
  if (!canEdit(entry.status, req.user!.cmsRole)) throw forbidden(`Entries that are ${entry.status.toLowerCase().replace("_", " ")} can't be edited with your role.`);
  if (entry.version !== input.version) throw conflict("Someone else saved this entry while you were editing. Reload to see their changes, then reapply yours.");
  const data = CONTENT_TYPES[entry.type as ContentType].parse(input.data);
  const prev = await working(entry);
  return prisma.$transaction(async (tx) => {
    const rev = await tx.cmsRevision.create({ data: { entryId: id, data: data as Prisma.InputJsonValue, seo: (input.seo ?? prev?.seo ?? {}) as Prisma.InputJsonValue, authorId: req.user!.id } });
    const updated = await tx.cmsEntry.update({
      where: { id, version: input.version },
      data: { workingRevisionId: rev.id, status: statusAfterEdit(entry.status), publishAt: entry.status === "SCHEDULED" ? null : entry.publishAt, slug: "slug" in data ? (data.slug as string) : entry.slug, locale: input.locale ?? entry.locale, evidenceUrl: input.evidenceUrl === undefined ? entry.evidenceUrl : input.evidenceUrl, version: { increment: 1 } }
    });
    await audit(req, "cms.edit", "cms_entry", id, { before: prev?.data, after: data }, tx);
    return updated;
  });
}

export async function transition(req: Request, id: string, action: Action, body: { note?: string; publishAt?: string }) {
  const entry = await prisma.cmsEntry.findUnique({ where: { id }, include: { notes: { where: { action: "submit" }, orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!entry) throw notFound("That entry");
  const publishAt = body.publishAt ? new Date(body.publishAt) : undefined;
  const check = canTransition({ action, status: entry.status, role: req.user!.cmsRole, note: body.note, publishAt, actorId: req.user!.id, lastSubmitterId: entry.notes[0]?.authorId });
  if (!check.ok) throw new AppError(check.code === "FORBIDDEN" || check.code === "SELF_APPROVAL" ? 403 : 422, check.code, check.message);

  if (["approve", "publish", "schedule"].includes(action)) {
    const rev = await working(entry);
    const blockers = publishBlockers(entry.type as ContentType, (rev?.data ?? {}) as Record<string, unknown>, (rev?.seo ?? {}) as Seo, entry.evidenceUrl);
    if (blockers.length) throw badRequest("This entry can't move forward yet.", { publish: blockers });
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const data: Prisma.CmsEntryUpdateInput = { status: check.to as CmsStatus, version: { increment: 1 } };
    if (action === "publish") { data.publishedRevisionId = entry.workingRevisionId; data.publishedAt = now; data.publishAt = null; }
    if (action === "schedule") data.publishAt = publishAt;
    if (action === "unschedule") data.publishAt = null;
    if (action === "unpublish" || action === "archive") data.publishedRevisionId = null;
    const updated = await tx.cmsEntry.update({ where: { id }, data });
    await tx.cmsNote.create({ data: { entryId: id, authorId: req.user!.id, action, text: body.note?.trim() || action.replace("_", " ") } });
    await audit(req, `cms.${action}`, "cms_entry", id, { before: { status: entry.status }, after: { status: check.to, publishAt } }, tx);
    return updated;
  });

  if (action === "schedule" && publishAt) await jobs.publishCmsEntryAt(id, publishAt);
  if (["publish", "unpublish", "archive"].includes(action)) await jobs.rebuildSite(`${action} ${entry.type}`);
  return result;
}

/** Called by the worker when a scheduled time arrives. Idempotent. */
export async function publishScheduled(entryId: string) {
  const e = await prisma.cmsEntry.findUnique({ where: { id: entryId } });
  if (!e || e.status !== "SCHEDULED" || !e.publishAt || e.publishAt > new Date(Date.now() + 5_000)) return false;
  await prisma.$transaction([
    prisma.cmsEntry.update({ where: { id: entryId }, data: { status: "PUBLISHED", publishedRevisionId: e.workingRevisionId, publishedAt: new Date(), publishAt: null, version: { increment: 1 } } }),
    prisma.auditLog.create({ data: { action: "cms.publish_scheduled", entity: "cms_entry", entityId: entryId, actorEmail: "scheduler" } })
  ]);
  return true;
}

export async function getEntry(id: string) {
  const entry = await prisma.cmsEntry.findUnique({ where: { id }, include: { notes: { orderBy: { createdAt: "asc" } }, revisions: { select: { id: true, createdAt: true, authorId: true }, orderBy: { createdAt: "desc" }, take: 50 } } });
  if (!entry) throw notFound("That entry");
  const rev = await working(entry);
  return { ...entry, data: rev?.data ?? {}, seo: rev?.seo ?? {} };
}
