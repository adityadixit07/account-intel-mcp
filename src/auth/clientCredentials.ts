/**
 * OAuth 2.0 `client_credentials` grant for machine-to-machine clients (our CLI, CI,
 * tests) — no browser, no PKCE. The MCP SDK's token handler intentionally omits this
 * grant, so we mount this thin interceptor on POST /token *before* the SDK router:
 * it handles `grant_type=client_credentials` and calls next() for everything else
 * (authorization_code / refresh_token), keeping a single spec-correct token endpoint.
 */
import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { clientsStore } from "./clientsStore.js";
import { resolveScopes } from "./provider.js";
import { tokens } from "./tokens.js";
import { config } from "../config.js";
import { logger } from "../logger.js";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Extract client_id/secret from body (client_secret_post) or Basic auth header. */
function readClientCredentials(req: Request): { clientId?: string; clientSecret?: string } {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Basic ")) {
    const [clientId, clientSecret] = Buffer.from(auth.slice(6), "base64").toString().split(":");
    return { clientId, clientSecret };
  }
  return { clientId: req.body?.client_id, clientSecret: req.body?.client_secret };
}

function oauthError(res: Response, status: number, error: string, description: string): void {
  res.status(status).setHeader("Cache-Control", "no-store");
  res.json({ error, error_description: description });
}

export async function clientCredentialsInterceptor(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (req.body?.grant_type !== "client_credentials") {
    return next(); // hand off to the SDK token handler
  }

  const { clientId, clientSecret } = readClientCredentials(req);
  if (!clientId || !clientSecret) {
    return oauthError(res, 401, "invalid_client", "Missing client credentials");
  }

  const client = await clientsStore.getClient(clientId);
  if (!client || !client.client_secret || !safeEqual(client.client_secret, clientSecret)) {
    return oauthError(res, 401, "invalid_client", "Client authentication failed");
  }
  if (!(client.grant_types ?? []).includes("client_credentials")) {
    return oauthError(res, 400, "unauthorized_client", "Client may not use client_credentials");
  }

  const requested = typeof req.body.scope === "string" ? req.body.scope.split(" ").filter(Boolean) : undefined;
  const scopes = resolveScopes(requested, client);
  const accessToken = await tokens.issueAccessToken(client.client_id, scopes);

  logger.info({ clientId: client.client_id, scopes }, "client_credentials token issued");
  res.status(200).setHeader("Cache-Control", "no-store");
  res.json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: config.tokenTtlSeconds,
    scope: scopes.join(" "),
  });
}
