/**
 * Express application wiring. Three surfaces:
 *   1. OAuth 2.1 Authorization Server (discovery, /authorize, /token, /register, /revoke)
 *      — provided by the MCP SDK, fronted by our client_credentials interceptor.
 *   2. Protected MCP endpoint (POST /mcp) — Streamable HTTP transport behind bearer auth.
 *   3. Public helpers: /health and the token-gated CSV download route.
 */
import { randomUUID } from "node:crypto";
import express, { type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import {
  mcpAuthRouter,
  getOAuthProtectedResourceMetadataUrl,
} from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { authProvider } from "../auth/provider.js";
import { clientCredentialsInterceptor } from "../auth/clientCredentials.js";
import { buildMcpServer } from "../mcp/server.js";
import { exportService } from "../services/exportService.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { config, ALL_SCOPES } from "../config.js";
import { AppError, NotFoundError } from "../errors.js";
import { logger } from "../logger.js";

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // Lightweight request logging with a per-request id.
  app.use((req, _res, next) => {
    (req as Request & { log?: unknown }).log = logger.child({
      requestId: randomUUID(),
      method: req.method,
      path: req.path,
    });
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", name: "account-intel-mcp", version: "1.0.0" });
  });

  // --- OAuth 2.1 Authorization Server ---
  // client_credentials interceptor runs first; it hands off (next) to the SDK's
  // token handler for authorization_code / refresh_token grants.
  app.post("/token", clientCredentialsInterceptor);
  app.use(
    mcpAuthRouter({
      provider: authProvider,
      issuerUrl: new URL(config.issuerUrl),
      resourceServerUrl: new URL(config.resourceId),
      scopesSupported: ALL_SCOPES,
      resourceName: "Account Intelligence MCP",
    }),
  );

  // --- Protected MCP endpoint (Streamable HTTP, stateful sessions) ---
  // Every /mcp request requires a valid bearer token (requireBearerAuth). A session
  // is created on `initialize` and reused via the Mcp-Session-Id header; per-request
  // auth (req.auth) is forwarded into tool handlers as extra.authInfo for scope checks.
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(new URL(config.resourceId));
  const bearer = requireBearerAuth({ verifier: authProvider, resourceMetadataUrl });
  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.post("/mcp", bearer, rateLimit, async (req: Request, res: Response) => {
    try {
      const sessionId = req.headers["mcp-session-id"] as string | undefined;
      let transport = sessionId ? transports.get(sessionId) : undefined;

      if (!transport && isInitializeRequest(req.body)) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            transports.set(sid, transport!);
          },
        });
        transport.onclose = () => {
          if (transport!.sessionId) transports.delete(transport!.sessionId);
        };
        await buildMcpServer().connect(transport);
      } else if (!transport) {
        res.status(400).json({
          jsonrpc: "2.0",
          error: { code: -32000, message: "No valid session; send an initialize request first" },
          id: null,
        });
        return;
      }
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error({ err }, "MCP request failed");
      if (!res.headersSent) res.status(500).json({ error: "internal_error" });
    }
  });

  // SSE stream (GET) and session termination (DELETE) reuse the existing session.
  const sessionRequest = async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    const transport = sessionId ? transports.get(sessionId) : undefined;
    if (!transport) {
      res.status(400).json({ error: "invalid_session" });
      return;
    }
    await transport.handleRequest(req, res);
  };
  app.get("/mcp", bearer, sessionRequest);
  app.delete("/mcp", bearer, sessionRequest);

  // --- CSV download (token-gated, from export_contacts) ---
  app.get("/downloads/:token", (req: Request, res: Response) => {
    try {
      const { filename, csv } = exportService.renderCsv(String(req.params.token));
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      const status = err instanceof NotFoundError ? 404 : err instanceof AppError ? 400 : 500;
      res.status(status).json({ error: err instanceof Error ? err.message : "error" });
    }
  });

  return app;
}
