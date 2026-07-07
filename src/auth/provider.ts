/**
 * OAuth 2.1 Authorization Server provider (implements the MCP SDK's
 * `OAuthServerProvider`). Supports **Authorization Code + PKCE** and **refresh
 * token** grants; the SDK's token handler performs PKCE (S256) verification before
 * calling `exchangeAuthorizationCode`. The separate `client_credentials` grant for
 * machine clients is handled by `clientCredentials.ts` (the SDK omits it by design).
 *
 * Authorization codes are one-time, short-lived, and bound to the requesting client.
 */
import { randomBytes } from "node:crypto";
import type { Response } from "express";
import type {
  OAuthServerProvider,
  AuthorizationParams,
} from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type {
  OAuthClientInformationFull,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { clientsStore } from "./clientsStore.js";
import { tokens } from "./tokens.js";
import { config } from "../config.js";
import { logger } from "../logger.js";

const CODE_TTL_MS = 5 * 60 * 1000;

interface CodeRecord {
  clientId: string;
  codeChallenge: string;
  scopes: string[];
  redirectUri: string;
  expiresAt: number;
}
const codes = new Map<string, CodeRecord>();

/** Intersect requested scopes with what the client is allowed; default to all client scopes. */
export function resolveScopes(requested: string[] | undefined, client: OAuthClientInformationFull): string[] {
  const allowed = (client.scope ?? "").split(" ").filter(Boolean);
  if (!requested || requested.length === 0) return allowed;
  return requested.filter((s) => allowed.includes(s));
}

function toTokenResponse(accessToken: string, refreshToken: string | undefined, scopes: string[]): OAuthTokens {
  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: config.tokenTtlSeconds,
    scope: scopes.join(" "),
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
  };
}

const SCOPE_DESCRIPTIONS: Record<string, string> = {
  "mcp:read": "Search companies and contacts",
  "mcp:enrich": "Reveal contact details (email, phone, LinkedIn)",
  "mcp:export": "Export contacts to a downloadable CSV",
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Human-facing consent screen shown by the authorization endpoint. */
function consentPage(client: OAuthClientInformationFull, scopes: string[], approveUrl: string, denyUrl: string): string {
  const name = escapeHtml(client.client_name || client.client_id);
  const rows = scopes
    .map((s) => `<li><code>${escapeHtml(s)}</code><span>${escapeHtml(SCOPE_DESCRIPTIONS[s] ?? s)}</span></li>`)
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Authorize · Account Intelligence</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 15px/1.5 -apple-system, system-ui, sans-serif; background: #0b0d12; color: #e6e8ee;
         display: grid; place-items: center; min-height: 100vh; margin: 0; }
  .card { width: 380px; background: #151823; border: 1px solid #232838; border-radius: 16px;
          padding: 28px; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
  .badge { width: 44px; height: 44px; border-radius: 12px; background: #3b5bfd; display: grid;
           place-items: center; font-weight: 700; color: #fff; }
  h1 { font-size: 18px; margin: 16px 0 4px; }
  p.sub { color: #9aa3b8; margin: 0 0 20px; font-size: 14px; }
  .app { font-weight: 600; color: #fff; }
  ul { list-style: none; padding: 0; margin: 0 0 22px; }
  li { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; background: #0f1220;
       border: 1px solid #222840; border-radius: 10px; margin-bottom: 8px; }
  li code { color: #7c9cff; font-size: 12px; }
  li span { color: #c3c9d8; font-size: 13px; }
  .actions { display: flex; gap: 10px; }
  a.btn { flex: 1; text-align: center; text-decoration: none; padding: 11px; border-radius: 10px; font-weight: 600; }
  a.approve { background: #3b5bfd; color: #fff; }
  a.deny { background: transparent; color: #9aa3b8; border: 1px solid #2a3145; }
</style></head><body>
  <div class="card">
    <div class="badge">AI</div>
    <h1>Authorize access</h1>
    <p class="sub"><span class="app">${name}</span> wants to access your <strong>Account Intelligence</strong> data with these permissions:</p>
    <ul>${rows}</ul>
    <div class="actions">
      <a class="btn deny" href="${escapeHtml(denyUrl)}">Deny</a>
      <a class="btn approve" href="${escapeHtml(approveUrl)}">Authorize</a>
    </div>
  </div>
</body></html>`;
}

export const authProvider: OAuthServerProvider = {
  get clientsStore() {
    return clientsStore;
  },

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    const scopes = resolveScopes(params.scopes, client);
    const code = randomBytes(24).toString("hex");
    codes.set(code, {
      clientId: client.client_id,
      codeChallenge: params.codeChallenge,
      scopes,
      redirectUri: params.redirectUri,
      expiresAt: Date.now() + CODE_TTL_MS,
    });

    const approve = new URL(params.redirectUri);
    approve.searchParams.set("code", code);
    if (params.state) approve.searchParams.set("state", params.state);

    const deny = new URL(params.redirectUri);
    deny.searchParams.set("error", "access_denied");
    if (params.state) deny.searchParams.set("state", params.state);

    logger.info({ clientId: client.client_id, scopes }, "authorization code issued");

    // Tests skip the UI for a scriptable redirect; the running server renders a
    // real consent screen so the OAuth 2.1 + PKCE flow is visible to the user.
    if (config.skipConsent) {
      res.redirect(approve.toString());
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.send(consentPage(client, scopes, approve.toString(), deny.toString()));
  },

  async challengeForAuthorizationCode(_client: OAuthClientInformationFull, authorizationCode: string): Promise<string> {
    const record = codes.get(authorizationCode);
    if (!record || record.expiresAt < Date.now()) {
      throw new Error("invalid_grant: authorization code is invalid or expired");
    }
    return record.codeChallenge;
  },

  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<OAuthTokens> {
    const record = codes.get(authorizationCode);
    if (!record || record.expiresAt < Date.now() || record.clientId !== client.client_id) {
      throw new Error("invalid_grant: authorization code is invalid or expired");
    }
    codes.delete(authorizationCode); // one-time use

    const accessToken = await tokens.issueAccessToken(client.client_id, record.scopes);
    const refreshToken = tokens.issueRefreshToken(client.client_id, record.scopes);
    return toTokenResponse(accessToken, refreshToken, record.scopes);
  },

  async exchangeRefreshToken(
    client: OAuthClientInformationFull,
    refreshToken: string,
    requestedScopes?: string[],
  ): Promise<OAuthTokens> {
    const record = tokens.consumeRefreshToken(refreshToken);
    const scopes =
      requestedScopes && requestedScopes.length
        ? requestedScopes.filter((s) => record.scopes.includes(s))
        : record.scopes;
    const accessToken = await tokens.issueAccessToken(client.client_id, scopes);
    const newRefresh = tokens.issueRefreshToken(client.client_id, scopes);
    return toTokenResponse(accessToken, newRefresh, scopes);
  },

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    return tokens.verifyAccessToken(token);
  },
};
