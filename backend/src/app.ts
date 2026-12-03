import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { randomUUID } from "node:crypto";
import { env, isProd } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { optionalAuth } from "./middleware/auth.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { learningRouter } from "./modules/learning/learning.routes.js";
import { assessmentRouter } from "./modules/assessment/assessment.routes.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { askRouter } from "./modules/ai/ask.routes.js";
import { careersRouter } from "./modules/careers/careers.routes.js";
import { cmsRouter } from "./modules/cms/cms.routes.js";
import { leadsRouter } from "./modules/leads/leads.routes.js";
import { privacyRouter } from "./modules/privacy/privacy.routes.js";
import { billingRouter } from "./modules/billing/billing.routes.js";
import { resourcesRouter } from "./modules/resources/resources.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind one load balancer

  app.use((req, res, next) => { req.requestId = (req.get("x-request-id") ?? randomUUID()).slice(0, 64); res.set("X-Request-Id", req.requestId); next(); });
  app.use(pinoHttp({ logger, genReqId: (req) => (req as express.Request).requestId, autoLogging: { ignore: (req) => req.url === "/healthz" } }));
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, // JSON API: nothing to render
    strictTransportSecurity: isProd ? { maxAge: 63_072_000, includeSubDomains: true, preload: true } : false,
    crossOriginResourcePolicy: { policy: "same-site" }
  }));
  app.use(cors({
    origin: (origin, cb) => (!origin || env.CORS_ORIGINS.includes(origin) ? cb(null, true) : cb(new Error("Origin not allowed"))),
    credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"], maxAge: 600
  }));
  app.use(compression());
  app.use(cookieParser());

  // Health checks (no auth, no rate limit)
  app.get("/healthz", (_req, res) => res.json({ ok: true }));
  app.get("/readyz", async (_req, res) => {
    try { await Promise.all([prisma.$queryRaw`SELECT 1`, redis.ping()]); res.json({ ok: true }); }
    catch { res.status(503).json({ ok: false }); }
  });

  // Billing first: its webhook needs the raw body, so it's mounted before the global JSON parser
  app.use("/api/v1", optionalAuth, billingRouter);

  app.use(express.json({ limit: "256kb" }));
  app.use("/api/v1", optionalAuth, globalLimiter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/leads", leadsRouter);
  app.use("/api/v1", learningRouter);
  app.use("/api/v1", assessmentRouter);
  app.use("/api/v1/ai", aiRouter);
  app.use("/api/v1", askRouter);
  app.use("/api/v1/careers", careersRouter);
  app.use("/api/v1/cms", cmsRouter);
  app.use("/api/v1/privacy", privacyRouter);
  app.use("/api/v1/admin", adminRouter);
  app.use("/api/v1", resourcesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
