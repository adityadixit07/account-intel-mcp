# Account Intelligence MCP Server

An **MCP (Model Context Protocol) server** that exposes a B2B account-intelligence
dataset — companies and contacts, à la Firmable / ZoomInfo / Apollo — as tools any
MCP-compatible AI client can call. Secured with **OAuth 2.1 + PKCE**.

- **5 tools:** `search_companies`, `get_company`, `search_contacts`, `enrich_contact`, `export_contacts`
- **Auth:** OAuth 2.1 Authorization Server built in (Authorization Code + PKCE *and* Client Credentials), scoped JWT access tokens — unauthenticated requests are rejected
- **Data:** SQLite + Drizzle ORM, seeded with **50 companies + 200 contacts** (deterministic)
- **Stack:** Node 20 · TypeScript · Express · `@modelcontextprotocol/sdk` · Zod · pino · Vitest
- **Design deep-dive:** see [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## Quickstart

```bash
cp .env.example .env        # sane defaults work out of the box
npm install
npm run dev                 # starts on http://localhost:3000, auto-creates + seeds the DB
```

In a second terminal, run the end-to-end demonstration:

```bash
npm run demo
```

The demo authenticates, discovers tools, calls all five, then shows a `401` for a
missing token and error handling for an unknown id and an insufficient scope.

```bash
npm test         # 18 tests: services, token/scope logic, and the full PKCE flow over HTTP
npm run typecheck
```

---

## The tools

| Tool | Input | Output | Scope |
|---|---|---|---|
| `search_companies` | `{ query, country?, limit? }` | `{ results: [{ id, name, industry, employees }] }` | `mcp:read` |
| `get_company` | `{ companyId }` | full company profile | `mcp:read` |
| `search_contacts` | `{ companyId, jobTitle? }` | `{ contacts: [{ id, name, title }] }` | `mcp:read` |
| `enrich_contact` | `{ contactId }` | `{ email, linkedin, phone }` | `mcp:enrich` |
| `export_contacts` | `{ contactIds: [...] }` | `{ downloadUrl }` (real CSV at `/downloads/:token`) | `mcp:export` |

> **Design note:** `search_contacts` returns only id/name/title. A contact's PII
> (email/LinkedIn/phone) is revealed **only** by `enrich_contact`, which requires the
> `mcp:enrich` scope and is audit-logged — modelling how real tools credit-gate data.

---

## Authentication (OAuth 2.1)

The server is its own OAuth 2.1 Authorization Server **and** the Resource Server. It
issues **scoped JWT** access tokens and rejects any `/mcp` request without a valid one
(`401` + `WWW-Authenticate` pointing at the protected-resource metadata).

**Scopes:** `mcp:read` (search/get) · `mcp:enrich` (reveal PII) · `mcp:export` (CSV export).

**Two grant types:**

| Grant | For | Notes |
|---|---|---|
| **Authorization Code + PKCE** | Interactive clients (Claude Desktop, Cursor) | Discovery + Dynamic Client Registration + `S256` PKCE. |
| **Client Credentials** | Machine clients (the demo CLI, CI) | No browser — ideal for automation. |

Get a machine token and call a tool by hand:

```bash
# 1. Token (client_credentials)
TOKEN=$(curl -s -X POST http://localhost:3000/token \
  -d grant_type=client_credentials \
  -d client_id=demo-mcp-client -d client_secret=demo-mcp-secret \
  -d 'scope=mcp:read mcp:enrich mcp:export' | jq -r .access_token)

# 2. Discover tools
curl -s http://localhost:3000/mcp -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

**OAuth discovery endpoints:**
`/.well-known/oauth-authorization-server` · `/.well-known/oauth-protected-resource/mcp`
· `/authorize` · `/token` · `/register` (DCR).

---

## Use it from an MCP client

> Full example configs for Claude Desktop, Cursor, VS Code, the custom CLI, and direct
> SDK usage are in **[docs/CLIENT-CONFIG.md](./docs/CLIENT-CONFIG.md)**.

### Claude Desktop / Cursor (via `mcp-remote`)

`mcp-remote` bridges stdio ↔ your HTTP server and drives the full OAuth + PKCE flow
(opens a browser to authorize). See [`claude_desktop_config.example.json`](./claude_desktop_config.example.json):

```json
{
  "mcpServers": {
    "account-intel": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/mcp"]
    }
  }
}
```

- **Claude Desktop:** `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS)
- **Cursor:** `~/.cursor/mcp.json`

Restart the client; the tools appear under this server. First use triggers the browser auth flow.

### Custom client

[`clients/demo-client.ts`](./clients/demo-client.ts) is a complete, commented MCP client
using the SDK — the reference for embedding this server in your own app.

---

## Non-functional requirements

The brief asked for two; this delivers five:

- **Validation** — every tool input is a Zod schema (also surfaced as JSON Schema at discovery).
- **Type safety** — Drizzle → services → Zod-typed tools, end to end.
- **Structured logging** — pino, per-request child loggers, secrets redacted.
- **Error handling** — a domain error taxonomy mapped to safe, structured MCP errors.
- **Rate limiting** — per-client fixed-window limiter (`429` + `Retry-After`).

---

## Project structure

```
src/
  config.ts            env parsed/validated with Zod (fail fast)
  http/app.ts          Express: OAuth router, protected /mcp, /downloads, /health
  auth/                OAuth provider (PKCE + refresh), client_credentials, JWTs, clients store
  mcp/                 McpServer + 5 thin tools + registration wrapper (scope + error mapping)
  services/            business logic (company / contact / enrichment / export)
  db/                  Drizzle schema, client (+ idempotent DDL), seed, repositories
  middleware/          rate limiter
clients/demo-client.ts custom MCP client demonstration
test/                  vitest: services, auth, PKCE integration
```

Dependencies point inward: `tools → services → repositories → db`. Swapping SQLite for
Postgres, or adding an auth strategy, is isolated to a single layer.

---

## Environment

See [`.env.example`](./.env.example). Key vars: `PORT`, `PUBLIC_URL` (OAuth issuer +
resource id), `JWT_SECRET`, `TOKEN_TTL_SECONDS`, `DEMO_CLIENT_ID/SECRET`, `DB_FILE`,
`RATE_LIMIT_*`, `LOG_LEVEL`.
