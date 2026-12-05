import { Router, type CookieOptions, type Response } from "express";
import { z } from "zod";
import { env, isProd } from "../../config/env.js";
import { ah, ok } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { audit } from "../../lib/audit.js";
import { unauthorized } from "../../lib/errors.js";
import { authenticate } from "../../middleware/auth.js";
import { authLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import * as svc from "./auth.service.js";

const COOKIE = "aia_rt";
/* SameSite: "strict" when the site and API share a registrable domain (aiacademy.in + api.aiacademy.in);
   "none" when they differ (e.g. agentzeta.github.io + api.aiacademy.in), which also requires Secure. */
const sameSite = env.COOKIE_SAMESITE;
const cookieOpts: CookieOptions = { httpOnly: true, secure: isProd || sameSite === "none", sameSite, path: "/api/v1/auth", maxAge: 30 * 86_400_000 };
const setRefresh = (res: Response, token: string) => res.cookie(COOKIE, token, cookieOpts);

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const password = z.string().min(12, "Use at least 12 characters.").max(256)
  .refine(p => /[a-zA-Z]/.test(p) && /\d|[^a-zA-Z]/.test(p), "Mix letters with numbers or symbols.");

export const authRouter = Router();

authRouter.post("/register", authLimiter, validate({ body: z.object({ email, password, firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().max(100).optional() }) }),
  ah(async (req, res) => {
    const user = await svc.register(req.body);
    const t = await svc.issueTokens(user, { ip: req.ip, userAgent: req.get("user-agent") });
    await audit(req, "auth.register", "user", user.id);
    setRefresh(res, t.refreshToken);
    ok(res, { user: svc.publicUser(user), accessToken: t.accessToken }, undefined, 201);
  }));

authRouter.post("/login", authLimiter, validate({ body: z.object({ email, password: z.string().min(1).max(256), totp: z.string().regex(/^\d{6}$/).optional() }) }),
  ah(async (req, res) => {
    const user = await svc.verifyCredentials(req.body.email, req.body.password, req.body.totp);
    const t = await svc.issueTokens(user, { ip: req.ip, userAgent: req.get("user-agent") });
    req.user = { id: user.id, email: user.email, role: user.role, cmsRole: user.cmsRole };
    await audit(req, "auth.login", "user", user.id);
    setRefresh(res, t.refreshToken);
    ok(res, { user: svc.publicUser(user), accessToken: t.accessToken });
  }));

authRouter.post("/refresh", authLimiter, ah(async (req, res) => {
  const token = req.cookies?.[COOKIE]; if (!token) throw unauthorized();
  const r = await svc.rotate(token, { ip: req.ip, userAgent: req.get("user-agent") });
  setRefresh(res, r.refreshToken);
  ok(res, { user: svc.publicUser(r.user), accessToken: r.accessToken });
}));

authRouter.post("/logout", ah(async (req, res) => {
  const token = req.cookies?.[COOKIE]; if (token) await svc.revoke(token);
  res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });
  ok(res, { signedOut: true });
}));

authRouter.get("/me", authenticate, ah(async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, include: { profile: true } });
  ok(res, { ...svc.publicUser(user), profile: user.profile });
}));
