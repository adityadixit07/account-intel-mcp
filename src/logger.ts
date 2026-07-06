/**
 * Structured logging (pino). One root logger; request-scoped child loggers are
 * created per MCP request carrying requestId / clientId / tool. Bearer tokens and
 * secrets are redacted so they never reach the logs.
 */
import { pino } from "pino";
import { config } from "./config.js";

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      "req.headers.authorization",
      "authorization",
      "access_token",
      "client_secret",
      "code_verifier",
      "token",
    ],
    censor: "[redacted]",
  },
  transport:
    process.env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } },
});

export type Logger = typeof logger;
