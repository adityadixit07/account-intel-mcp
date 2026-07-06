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

    // This demo AS auto-approves for registered clients (no consent UI). A production
    // build would render a consent screen here before issuing the code.
    const redirect = new URL(params.redirectUri);
    redirect.searchParams.set("code", code);
    if (params.state) redirect.searchParams.set("state", params.state);
    logger.info({ clientId: client.client_id, scopes }, "authorization code issued");
    res.redirect(redirect.toString());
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
