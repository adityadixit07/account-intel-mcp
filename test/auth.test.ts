import { describe, it, expect } from "vitest";
import { tokens } from "../src/auth/tokens.js";
import { resolveScopes } from "../src/auth/provider.js";
import { UnauthorizedError } from "../src/errors.js";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";

describe("token service", () => {
  it("issues and verifies a scoped access token", async () => {
    const token = await tokens.issueAccessToken("client-a", ["mcp:read", "mcp:enrich"]);
    const info = await tokens.verifyAccessToken(token);
    expect(info.clientId).toBe("client-a");
    expect(info.scopes).toEqual(["mcp:read", "mcp:enrich"]);
    expect(info.expiresAt).toBeTypeOf("number");
  });

  it("rejects a tampered/invalid token", async () => {
    await expect(tokens.verifyAccessToken("not-a-jwt")).rejects.toThrow(UnauthorizedError);
  });

  it("round-trips a refresh token", () => {
    const rt = tokens.issueRefreshToken("client-b", ["mcp:read"]);
    expect(tokens.consumeRefreshToken(rt)).toEqual({ clientId: "client-b", scopes: ["mcp:read"] });
  });
});

describe("resolveScopes", () => {
  const client = { scope: "mcp:read mcp:enrich" } as OAuthClientInformationFull;

  it("defaults to all client scopes when none requested", () => {
    expect(resolveScopes(undefined, client)).toEqual(["mcp:read", "mcp:enrich"]);
  });

  it("intersects requested scopes with allowed and drops disallowed", () => {
    expect(resolveScopes(["mcp:read", "mcp:export"], client)).toEqual(["mcp:read"]);
  });
});
