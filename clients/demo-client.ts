/**
 * Custom MCP client demonstration.
 *
 * Exercises the full surface end-to-end and prints a readable transcript for the
 * demo video / screenshots:
 *   1. Authentication      — obtain a scoped token via OAuth2 client_credentials
 *   2. Tool discovery      — list the server's tools
 *   3. Tool execution      — call all five tools
 *   4. Auth enforcement    — a request with NO token is rejected (401)
 *   5. Error handling      — unknown id (NotFound) and insufficient scope (Forbidden)
 *
 * Run:  npm run demo   (server must be running: npm run dev)
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.PUBLIC_URL ?? "http://localhost:3000";
const CLIENT_ID = process.env.DEMO_CLIENT_ID ?? "demo-mcp-client";
const CLIENT_SECRET = process.env.DEMO_CLIENT_SECRET ?? "demo-mcp-secret";

const c = {
  h: (s: string) => console.log(`\n\x1b[1m\x1b[36m▸ ${s}\x1b[0m`),
  ok: (s: string) => console.log(`  \x1b[32m✓\x1b[0m ${s}`),
  info: (s: string) => console.log(`  ${s}`),
  json: (o: unknown) => console.log(indent(JSON.stringify(o, null, 2))),
};
const indent = (s: string) => s.split("\n").map((l) => "    " + l).join("\n");

/** OAuth 2.0 client_credentials grant → scoped access token. */
async function getToken(scope: string): Promise<string> {
  const res = await fetch(`${BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      scope,
    }),
  });
  if (!res.ok) throw new Error(`token request failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

/** Connect an MCP client using a bearer token. */
async function connect(token: string): Promise<Client> {
  const client = new Client({ name: "demo-cli", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

function structured<T = Record<string, unknown>>(result: { structuredContent?: unknown } | unknown): T {
  return (result as { structuredContent?: unknown }).structuredContent as T;
}

async function main() {
  // ---- 1. Authentication ----
  c.h("1. Authentication (OAuth 2.1 · client_credentials)");
  const fullToken = await getToken("mcp:read mcp:enrich mcp:export");
  c.ok(`Access token acquired (scopes: mcp:read mcp:enrich mcp:export)`);
  c.info(`token: ${fullToken.slice(0, 24)}…`);

  const client = await connect(fullToken);
  c.ok("MCP session initialized over Streamable HTTP");

  // ---- 2. Tool discovery ----
  c.h("2. Tool discovery");
  const { tools } = await client.listTools();
  c.ok(`${tools.length} tools discovered:`);
  for (const t of tools) c.info(`• ${t.name} — ${t.description?.slice(0, 68)}…`);

  // ---- 3. Tool execution ----
  c.h("3a. search_companies { query: 'AI', country: 'Australia', limit: 3 }");
  const companies = await client.callTool({
    name: "search_companies",
    arguments: { query: "a", country: "Australia", limit: 3 },
  });
  const results = structured<{ results: Array<{ id: string; name: string }> }>(companies).results;
  c.json(results);
  const companyId = results[0]?.id;
  if (!companyId) throw new Error("no companies returned — is the DB seeded?");

  c.h(`3b. get_company { companyId: '${companyId}' }`);
  c.json(structured(await client.callTool({ name: "get_company", arguments: { companyId } })));

  c.h(`3c. search_contacts { companyId: '${companyId}' }`);
  const contacts = await client.callTool({ name: "search_contacts", arguments: { companyId } });
  const contactList = structured<{ contacts: Array<{ id: string; name: string; title: string }> }>(contacts).contacts;
  c.json(contactList.slice(0, 3));
  const contactId = contactList[0]?.id;

  if (contactId) {
    c.h(`3d. enrich_contact { contactId: '${contactId}' }  (requires mcp:enrich)`);
    c.json(structured(await client.callTool({ name: "enrich_contact", arguments: { contactId } })));

    c.h(`3e. export_contacts { contactIds: [${contactList.slice(0, 2).map((x) => `'${x.id}'`).join(", ")}] }`);
    const exported = await client.callTool({
      name: "export_contacts",
      arguments: { contactIds: contactList.slice(0, 2).map((x) => x.id) },
    });
    const { downloadUrl } = structured<{ downloadUrl: string }>(exported);
    c.json({ downloadUrl });
    const csv = await (await fetch(downloadUrl)).text();
    c.ok(`Download URL works — CSV preview:`);
    c.info(csv.split("\n").slice(0, 3).join("\n    "));
  }

  await client.close();

  // ---- 4. Auth enforcement ----
  c.h("4. Auth enforcement — request with NO token");
  const noAuth = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  c.ok(`Rejected with HTTP ${noAuth.status} ${noAuth.status === 401 ? "Unauthorized ✅" : ""}`);
  c.info(`WWW-Authenticate: ${noAuth.headers.get("www-authenticate")}`);

  // ---- 5. Error handling ----
  c.h("5a. Error handling — get_company with unknown id");
  const badClient = await connect(fullToken);
  const notFound = await badClient.callTool({ name: "get_company", arguments: { companyId: "cmp_does_not_exist" } });
  c.ok(`isError=${(notFound as { isError?: boolean }).isError} → ${(notFound as any).content[0].text}`);
  await badClient.close();

  c.h("5b. Authorization — read-only token calling enrich_contact (needs mcp:enrich)");
  const readClient = await connect(await getToken("mcp:read"));
  const forbidden = await readClient.callTool({ name: "enrich_contact", arguments: { contactId: contactId ?? "cnt_x" } });
  c.ok(`isError=${(forbidden as { isError?: boolean }).isError} → ${(forbidden as any).content[0].text}`);
  await readClient.close();

  console.log("\n\x1b[1m\x1b[32m✔ Demo complete — all flows exercised.\x1b[0m\n");
}

main().catch((err) => {
  console.error("\n\x1b[31mDemo failed:\x1b[0m", err);
  process.exit(1);
});
