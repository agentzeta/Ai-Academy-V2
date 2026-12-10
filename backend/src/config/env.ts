import { z } from "zod";

/** Validated, typed configuration. The process exits at boot if anything required is missing. */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8080),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  CORS_ORIGINS: z.string().default("").transform(s => s.split(",").map(x => x.trim()).filter(Boolean)),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_ISSUER: z.string().default("https://api.aiacademy.in"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  COOKIE_SAMESITE: z.enum(["strict", "lax", "none"]).default("lax"),
  DATA_DIR: z.string().optional(),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  DATA_ENCRYPTION_KEY: z.string().optional(),
  CREDENTIAL_SIGNING_KEY: z.string().optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GOOGLE_AI_API_KEY: z.string().optional(),
  MODEL_CLAUDE: z.string().default("claude-sonnet-5-5"),
  MODEL_GPT: z.string().default("gpt-4.1"),
  MODEL_GEMINI: z.string().default("gemini-2.5-flash"),
  MODEL_TUTOR: z.string().default("claude-sonnet-5-5"),
  MODEL_GRADER: z.string().default("claude-sonnet-5-5"),
  AI_MONTHLY_BUDGET_USD: z.coerce.number().positive().default(3000),

  AWS_REGION: z.string().default("ap-south-1"),
  S3_BUCKET: z.string().default("aiacademy-media"),
  S3_UPLOAD_BUCKET: z.string().default("aiacademy-uploads"),

  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  SMTP_URL: z.string().optional(),
  EMAIL_FROM: z.string().default("AI Academy <hello@aiacademy.in>"),

  SITE_REBUILD_REPO: z.string().optional(),
  SITE_REBUILD_TOKEN: z.string().optional(),

  /* Trigger.dev: set to run background jobs on Trigger.dev instead of the BullMQ worker */
  TRIGGER_SECRET_KEY: z.string().optional(),

  SENTRY_DSN: z.string().optional()
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === "production") {
    for (const k of ["DATA_ENCRYPTION_KEY", "CREDENTIAL_SIGNING_KEY", "RAZORPAY_WEBHOOK_SECRET"] as const) {
      if (!env[k]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message: `${k} is required in production` });
    }
    if (env.CORS_ORIGINS.some(o => o === "*")) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["CORS_ORIGINS"], message: "Wildcard CORS is not allowed in production" });
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error("Invalid environment configuration:\n" + parsed.error.issues.map(i => `  ${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
