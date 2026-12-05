import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";
import { sha256 } from "./crypto.js";

/** Append-only audit trail. Never throws into the request path. */
export async function audit(req: Request | null, action: string, entity: string, entityId?: string, change?: { before?: unknown; after?: unknown }, tx: Prisma.TransactionClient = prisma) {
  try {
    await tx.auditLog.create({
      data: {
        action, entity, entityId,
        actorId: req?.user?.id, actorEmail: req?.user?.email,
        ip: req?.ip ? sha256(req.ip).slice(0, 16) : undefined, requestId: req?.requestId,
        before: (change?.before ?? undefined) as Prisma.InputJsonValue | undefined,
        after: (change?.after ?? undefined) as Prisma.InputJsonValue | undefined
      }
    });
  } catch (err) {
    if (tx !== prisma) throw err; // inside a transaction the statement already aborted it; let the caller roll back
    /* outside a transaction, audit failures are reported by DB monitoring, not to the user */
  }
}
