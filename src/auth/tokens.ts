/**
 * Token service. Access tokens are stateless, scoped **JWTs** (HS256 via `jose`)
 * verified in-process on every request — no introspection round-trip. Refresh
 * tokens are opaque handles kept in an in-memory store (swap for Redis/DB in prod).
 */
import { SignJWT, jwtVerify } from "jose";
import { randomBytes } from "node:crypto";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { config } from "../config.js";
import { UnauthorizedError } from "../errors.js";

const secret = new TextEncoder().encode(config.jwtSecret);

interface RefreshRecord {
  clientId: string;
  scopes: string[];
}
const refreshStore = new Map<string, RefreshRecord>();

export const tokens = {
  async issueAccessToken(clientId: string, scopes: string[]): Promise<string> {
    return new SignJWT({ scope: scopes.join(" ") })
      .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
      .setSubject(clientId)
      .setIssuer(config.issuerUrl)
      .setAudience(config.resourceId)
      .setIssuedAt()
      .setExpirationTime(`${config.tokenTtlSeconds}s`)
      .sign(secret);
  },

  issueRefreshToken(clientId: string, scopes: string[]): string {
    const token = randomBytes(32).toString("hex");
    refreshStore.set(token, { clientId, scopes });
    return token;
  },

  consumeRefreshToken(token: string): RefreshRecord {
    const record = refreshStore.get(token);
    if (!record) throw new UnauthorizedError("Invalid refresh token");
    return record;
  },

  /** Verify a bearer access token; returns AuthInfo or throws UnauthorizedError. */
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    try {
      const { payload } = await jwtVerify(token, secret, {
        issuer: config.issuerUrl,
        audience: config.resourceId,
      });
      const scopes = typeof payload.scope === "string" ? payload.scope.split(" ").filter(Boolean) : [];
      return {
        token,
        clientId: String(payload.sub),
        scopes,
        expiresAt: payload.exp,
        resource: new URL(config.resourceId),
      };
    } catch {
      throw new UnauthorizedError("Invalid or expired access token");
    }
  },
};
