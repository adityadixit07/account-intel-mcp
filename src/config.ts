/**
 * Environment configuration, parsed and validated once at startup with Zod.
 * Fails fast with a readable error if anything is missing/malformed — so a
 * misconfigured deploy never boots into a half-working state.
 */
import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_URL: z.string().url().default("http://localhost:3000"),

  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars"),
  TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
  DEMO_CLIENT_ID: z.string().min(1).default("demo-mcp-client"),
  DEMO_CLIENT_SECRET: z.string().min(1).default("demo-mcp-secret"),

  DB_FILE: z.string().default("./data/app.db"),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),

  // When "true", the authorization endpoint auto-approves (no consent screen).
  // Used by the test suite for a scriptable redirect; the running server shows
  // a real consent page so the OAuth flow is visible/demoable.
  SKIP_CONSENT: z.enum(["true", "false"]).default("false"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error(
    "Invalid environment configuration:\n" +
      parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n"),
  );
  process.exit(1);
}

const env = parsed.data;

/** Scopes this authorization server understands, gating the tools. */
export const SCOPES = {
  READ: "mcp:read",
  ENRICH: "mcp:enrich",
  EXPORT: "mcp:export",
} as const;

export const ALL_SCOPES = [SCOPES.READ, SCOPES.ENRICH, SCOPES.EXPORT];

export const config = {
  port: env.PORT,
  publicUrl: env.PUBLIC_URL.replace(/\/$/, ""),
  /** OAuth issuer identifier. */
  issuerUrl: env.PUBLIC_URL.replace(/\/$/, ""),
  /** RFC 8707 resource identifier — the MCP endpoint tokens are minted for. */
  get resourceId() {
    return `${config.publicUrl}/mcp`;
  },
  jwtSecret: env.JWT_SECRET,
  tokenTtlSeconds: env.TOKEN_TTL_SECONDS,
  demoClientId: env.DEMO_CLIENT_ID,
  demoClientSecret: env.DEMO_CLIENT_SECRET,
  dbFile: env.DB_FILE,
  rateLimit: { windowMs: env.RATE_LIMIT_WINDOW_MS, max: env.RATE_LIMIT_MAX },
  logLevel: env.LOG_LEVEL,
  skipConsent: env.SKIP_CONSENT === "true",
};

export type Config = typeof config;
