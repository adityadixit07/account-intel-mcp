import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../src/http/app.js";
import { tokens } from "../src/auth/tokens.js";

const PORT = 3123;
const BASE = `http://localhost:${PORT}`;
let server: Server;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(PORT, () => resolve());
  });
});
afterAll(() => server?.close());

const base64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Fetch the /authorize consent page and pull the "Authorize" link (carries the code), like a browser user clicking Approve. */
async function authorizeViaConsent(authUrl: URL): Promise<URL> {
  const res = await fetch(authUrl);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/html");
  const html = await res.text();
  const match = html.match(/href="([^"]*\bcode=[^"]*)"/);
  if (!match) throw new Error("consent page did not contain an approve link");
  return new URL(match[1]!.replace(/&amp;/g, "&"));
}

async function clientCredentialsToken(scope: string): Promise<string> {
  const res = await fetch(`${BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: "demo-mcp-client",
      client_secret: "demo-mcp-secret",
      scope,
    }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { access_token: string }).access_token;
}

describe("auth enforcement", () => {
  it("rejects an unauthenticated /mcp request with 401 + WWW-Authenticate", async () => {
    const res = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("resource_metadata");
  });

  it("rejects bad client credentials on /token", async () => {
    const res = await fetch(`${BASE}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: "demo-mcp-client",
        client_secret: "wrong",
      }),
    });
    expect(res.status).toBe(401);
  });
});

describe("client_credentials + MCP tools", () => {
  it("discovers 5 tools and executes search_companies", async () => {
    const token = await clientCredentialsToken("mcp:read mcp:enrich mcp:export");
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    );

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ["enrich_contact", "export_contacts", "get_company", "search_companies", "search_contacts"],
    );

    const res = await client.callTool({ name: "search_companies", arguments: { query: "a", limit: 2 } });
    const results = (res.structuredContent as { results: unknown[] }).results;
    expect(results.length).toBeGreaterThan(0);
    await client.close();
  });
});

describe("OAuth 2.1 Authorization Code + PKCE", () => {
  it("completes authorize -> code -> token with S256 PKCE", async () => {
    const verifier = base64url(randomBytes(32));
    const challenge = base64url(createHash("sha256").update(verifier).digest());
    const redirectUri = "http://127.0.0.1:8787/callback";

    // 1) Authorization request -> consent page whose Approve link carries the code.
    const authUrl = new URL(`${BASE}/authorize`);
    authUrl.search = new URLSearchParams({
      response_type: "code",
      client_id: "demo-mcp-client",
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope: "mcp:read",
      state: "xyz",
    }).toString();

    const approveUrl = await authorizeViaConsent(authUrl);
    const code = approveUrl.searchParams.get("code")!;
    expect(code).toBeTruthy();
    expect(approveUrl.searchParams.get("state")).toBe("xyz");

    // 2) Exchange the code (with the PKCE verifier) for an access token.
    const tokenRes = await fetch(`${BASE}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
        client_id: "demo-mcp-client",
        client_secret: "demo-mcp-secret",
      }),
    });
    expect(tokenRes.status).toBe(200);
    const body = (await tokenRes.json()) as { access_token: string; scope: string };
    expect(body.scope).toBe("mcp:read");

    // 3) The issued token is valid and carries the granted scope.
    const info = await tokens.verifyAccessToken(body.access_token);
    expect(info.scopes).toEqual(["mcp:read"]);

    // 4) A wrong PKCE verifier must be rejected.
    const badVerifier = base64url(randomBytes(32));
    const authUrl2 = new URL(`${BASE}/authorize`);
    authUrl2.search = new URLSearchParams({
      response_type: "code",
      client_id: "demo-mcp-client",
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope: "mcp:read",
    }).toString();
    const code2 = (await authorizeViaConsent(authUrl2)).searchParams.get("code")!;
    const badRes = await fetch(`${BASE}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code2,
        code_verifier: badVerifier,
        redirect_uri: redirectUri,
        client_id: "demo-mcp-client",
        client_secret: "demo-mcp-secret",
      }),
    });
    expect(badRes.status).toBe(400); // invalid_grant: PKCE mismatch
  });
});
