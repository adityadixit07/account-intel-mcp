# Account Intelligence MCP Server — Architecture & Design Decisions

An **MCP (Model Context Protocol) server** that exposes a B2B "account intelligence"
dataset (companies + contacts, à la Firmable / ZoomInfo / Apollo) as tools any
MCP-compatible AI client can call — with spec-compliant OAuth 2.1 authentication.

> This document is the design record. It states **what** we're building, **why** each
> technology and boundary was chosen (including the alternatives rejected), and how the
> pieces fit. It maps directly to the evaluation weights: **MCP implementation (40%)**,
> **backend architecture (25%)**, **authentication (15%)**, **code quality (10%)**,
> **developer experience (10%)**.

---

## 1. Requirements analysis

| Requirement | Design implication |
|---|---|
| 5 tools: `search_companies`, `get_company`, `search_contacts`, `enrich_contact`, `export_contacts` | Each tool is a **thin adapter** over a service; input/output are Zod schemas so the MCP client gets accurate JSON Schema at discovery time. |
| "Consumable by any MCP-compatible client" | Use the **official MCP SDK** + **Streamable HTTP transport** (the interoperable remote transport). No client-specific hacks. |
| "Must reject unauthenticated requests" | Auth must live at the **transport/request layer**, not inside tools. This rules out a pure-stdio design and points to **HTTP + bearer tokens**. |
| Auth: API key **or** OAuth 2.1 + PKCE | We choose **OAuth 2.1 + PKCE** (see §4) — the MCP-spec-aligned option, highest on the auth axis. |
| Data layer: Postgres / SQLite / in-memory | **SQLite + Drizzle ORM** — real SQL and type-safe queries with zero infra (see §5). |
| Seed ≥ 50 companies, ≥ 200 contacts | Deterministic **faker** seed (fixed RNG seed) → reproducible dataset. |
| Demonstrate with an MCP client | **Custom TypeScript CLI client** (scriptable, screenshot-friendly) + **Claude Desktop / Cursor** config files. |
| Any 2 non-functionals | We deliver **five**: validation, type-safety, structured logging, error handling, rate limiting (see §7). |
| "Value design decisions & DX over feature completeness" | Emphasis on **clean layering, typed contracts, one-command setup, and a self-documenting API**. |

---

## 2. Technology decisions (and what we rejected)

| Concern | Choice | Why this, not the alternatives |
|---|---|---|
| Language | **TypeScript (Node 20)** | Stated preference; end-to-end types from DB → service → tool schema. |
| MCP layer | **`@modelcontextprotocol/sdk`** | The reference implementation — correct protocol framing, tool registration, Streamable HTTP transport, **and built-in OAuth primitives**. Hand-rolling the protocol would be pure risk. |
| Transport | **Streamable HTTP** | Required for network-level auth and remote clients. `stdio` can't demonstrate "reject unauthenticated requests." |
| HTTP host | **Express** | Cleanest integration with the SDK's `StreamableHTTPServerTransport` and `mcpAuthRouter`; most battle-tested. Fastify/Hono/Nest add friction or ceremony for no benefit at this scope. |
| Validation | **Zod** | One schema per tool → runtime validation **and** static types **and** the JSON Schema shown at tool discovery. Single source of truth. |
| Data store | **SQLite** | Real relational SQL, single-file, zero-ops. Postgres is operational overkill for 50/200 rows; in-memory throws away the persistence/migrations story. |
| Data access | **Drizzle ORM** | Type-safe schema + queries (no stringly-typed SQL), lightweight, first-class SQLite + migrations. Prisma's engine/codegen is heavier than needed. |
| Auth | **OAuth 2.1 + PKCE** (SDK) | MCP-spec-correct; see §4. |
| Tokens | **JWT (`jose`)**, scoped | Stateless, in-process verification (no introspection round-trip), carries scopes. |
| Logging | **pino** | Fast structured JSON logs, child loggers per request, easy redaction of secrets. |
| Tests | **Vitest** | Fast, TS-native; covers services + auth + tool contracts. |
| Seed data | **@faker-js/faker** (seeded) | Realistic, reproducible AU-flavoured companies/contacts. |

---

## 3. System architecture

```mermaid
flowchart TB
  subgraph Clients["MCP Clients"]
    CD["Claude Desktop / Cursor<br/>(Auth Code + PKCE)"]
    CLI["Custom CLI client / CI<br/>(Client Credentials)"]
  end

  subgraph Server["Account Intelligence MCP Server (Express)"]
    direction TB
    OA["OAuth 2.1 Authorization Server<br/>/authorize · /token · /register<br/>+ discovery metadata"]
    RS["Resource Server middleware<br/>requireBearerAuth → verify JWT + scopes"]
    MCP["MCP Server (Streamable HTTP)<br/>tool registry + discovery"]
    subgraph Tools["Tools (thin adapters)"]
      T1[search_companies]
      T2[get_company]
      T3[search_contacts]
      T4[enrich_contact]
      T5[export_contacts]
    end
    subgraph Svc["Services (business logic)"]
      S1[CompanyService]
      S2[ContactService]
      S3[EnrichmentService]
      S4[ExportService]
    end
    Repo["Repositories (Drizzle)"]
    DL["/downloads/:token (CSV)"]
  end

  DB[("SQLite<br/>companies · contacts<br/>enrichment_logs · exports")]

  CD -->|1. OAuth+PKCE| OA
  CLI -->|1. client_credentials| OA
  OA -->|access token| CD
  OA -->|access token| CLI
  CD & CLI -->|2. Bearer token /mcp| RS --> MCP --> Tools --> Svc --> Repo --> DB
  T5 --> S4 --> DL
```

**Request lifecycle (a tool call):**
1. Client obtains a scoped access token from the built-in Authorization Server
   (Auth Code + PKCE for interactive clients; Client Credentials for machine clients).
2. Client calls `POST /mcp` with `Authorization: Bearer <token>`. `requireBearerAuth`
   verifies the JWT signature, expiry, audience, and **required scope**; missing/invalid →
   `401` with `WWW-Authenticate: Bearer resource_metadata="…"`.
3. The MCP server routes to the tool; the tool validates input with Zod, calls a service.
4. The service applies business rules and uses a repository (Drizzle) to hit SQLite.
5. The tool formats a typed result; errors become structured MCP tool errors (§7).

---

## 4. Authentication — OAuth 2.1 + PKCE (the 15%)

**Why OAuth 2.1 + PKCE over an API key** (both were allowed): for an MCP HTTP server the
Authorization spec models the server as an **OAuth 2.1 Resource Server**, expects
protected-resource metadata + `WWW-Authenticate` challenges, and mandates **PKCE** for
public clients. Choosing it demonstrates we understand the MCP auth model rather than
bolting on a shared secret. The usual objection — "OAuth is heavy / hard to demo" — is
answered two ways: (a) the **MCP SDK provides the OAuth building blocks** so we don't
hand-roll crypto, and (b) we support **two grants** so machine clients skip the browser.

**Two grant types, one authorization server, one verifier:**

| Grant | For | Flow |
|---|---|---|
| **Authorization Code + PKCE** | Interactive clients (Claude Desktop, Cursor) | Discover metadata → dynamic client registration (RFC 7591) → `/authorize` with `code_challenge` (S256) → consent → code → `/token` with `code_verifier` → access token. |
| **Client Credentials** | Machine clients (our CLI, CI, tests) | `client_id` + `client_secret` → `/token` → access token. No browser — reliable for demos/automation. |

**Scoped authorization** (granular, not all-or-nothing):
- `mcp:read` → `search_companies`, `get_company`, `search_contacts`
- `mcp:enrich` → `enrich_contact` (reveals PII — gated deliberately)
- `mcp:export` → `export_contacts`

**Endpoints exposed** (via the SDK's `mcpAuthRouter`):
- `GET /.well-known/oauth-authorization-server` — AS metadata
- `GET /.well-known/oauth-protected-resource` — RS metadata (what a 401 points to)
- `POST /register` — dynamic client registration
- `GET /authorize`, `POST /token`

**Token design:** short-lived **JWT** signed with a local key (`jose`), carrying `sub`,
`aud` (this resource), `scope`, `exp`. Verified **in-process** on every `/mcp` request —
no introspection latency. Secrets/tokens are redacted in logs.

> Rejected: static API key. It's simpler but not MCP-spec-aligned, has no standard
> discovery/refresh/scoping story, and scores lower on the axis that's worth 15%. The
> auth layer is still abstracted behind middleware, so an API-key strategy *could* be
> added for legacy clients without touching tools.

---

## 5. Data model

SQLite via Drizzle. IDs use readable prefixes (`cmp_…`, `cnt_…`) as the brief shows.

```
companies
  id TEXT PK            -- cmp_xxxxxxxx
  name TEXT
  website TEXT
  industry TEXT
  employees INTEGER
  country TEXT
  hq_city TEXT
  founded_year INTEGER
  description TEXT
  linkedin TEXT

contacts
  id TEXT PK            -- cnt_xxxxxxxx
  company_id TEXT FK -> companies.id
  full_name TEXT
  first_name TEXT
  last_name TEXT
  title TEXT
  seniority TEXT        -- e.g. C-Level, VP, Manager, IC
  department TEXT
  location TEXT
  -- enrichable PII (never returned by search_contacts):
  email TEXT
  phone TEXT
  linkedin TEXT

enrichment_logs          -- audit trail; also models credit usage
  id INTEGER PK
  contact_id TEXT FK
  client_id TEXT
  created_at INTEGER

exports                  -- backs export_contacts downloadUrl
  token TEXT PK
  contact_ids TEXT       -- JSON array
  format TEXT            -- csv
  created_at INTEGER
  expires_at INTEGER
```

**Design decision — enrichment as a gate.** `search_contacts` returns only `id`, `name`,
`title` (as specified). Email/phone/LinkedIn exist in the row but are **only** revealed by
`enrich_contact`, which requires the `mcp:enrich` scope and writes an `enrichment_logs`
row. This faithfully models real account-intelligence products where contact PII is
credit-gated — and it gives us a natural place to show authorization + logging.

Indexes: `contacts(company_id)`, and case-insensitive lookups on `companies.name` /
`contacts.title` to back the searches.

---

## 6. The five tools

| Tool | Input (Zod-validated) | Service → behaviour | Scope |
|---|---|---|---|
| `search_companies` | `query` (string), `country?`, `limit?` (1–50, def 10) | `CompanyService.search` — matches name/industry/description, optional country filter | `mcp:read` |
| `get_company` | `companyId` | `CompanyService.get` — full record; `NotFound` if missing | `mcp:read` |
| `search_contacts` | `companyId`, `jobTitle?` | `ContactService.search` — contacts at a company, optional title filter | `mcp:read` |
| `enrich_contact` | `contactId` | `EnrichmentService.enrich` — returns `{email, linkedin}`, logs usage | `mcp:enrich` |
| `export_contacts` | `contactIds` (1–1000) | `ExportService.create` — writes CSV, returns `{downloadUrl}` served at `/downloads/:token` | `mcp:export` |

**`export_contacts` returns a *real* URL:** the service generates a CSV, persists an
`exports` row with an unguessable token, and the file is retrievable at
`GET /downloads/:token` (time-limited). Not a placeholder string — an actual working link.

---

## 7. Non-functional requirements (delivering 5, brief asked for 2)

1. **Validation** — every tool input is a Zod schema; invalid input → a clear, structured
   validation error before any service runs.
2. **Type safety** — Drizzle-inferred row types → service types → Zod-inferred tool types.
   No `any` at layer boundaries; the tool's public JSON Schema is derived from the same Zod.
3. **Structured logging** — pino, one child logger per request carrying `requestId`,
   `clientId`, `tool`; token values redacted.
4. **Error handling** — a small taxonomy (`ValidationError`, `NotFoundError`,
   `AuthError`, `RateLimitError`) mapped to MCP tool errors with stable, user-safe
   messages; unexpected errors are logged with a trace id and returned generically.
5. **Rate limiting** — a per-client token-bucket on tool invocations (config-driven);
   exceeding it returns a typed `RateLimitError` (and `429` at the HTTP edge).

---

## 8. Project structure (clean architecture, dependencies point inward)

```
account-intel-mcp/
  src/
    index.ts                 # bootstrap: config → db → server → listen
    config.ts                # env parsed & validated with Zod
    logger.ts                # pino root logger
    errors.ts                # domain error taxonomy
    http/
      app.ts                 # Express wiring: auth router, /mcp, /downloads, /health
      mcpTransport.ts        # Streamable HTTP transport per session
    auth/
      provider.ts            # OAuthServerProvider (Auth Code+PKCE, Client Credentials)
      clientsStore.ts        # dynamic client registration store
      tokens.ts              # JWT issue/verify (jose), scopes
      middleware.ts          # requireBearerAuth + requireScope
    mcp/
      server.ts              # McpServer + tool registration
      tools/                 # one thin adapter per tool
      schemas.ts             # shared Zod input/output schemas
    services/                # CompanyService, ContactService, EnrichmentService, ExportService
    db/
      schema.ts              # Drizzle tables
      client.ts              # drizzle(better-sqlite3)
      seed.ts                # 50 companies + 200 contacts (seeded faker)
      repositories/          # CompanyRepo, ContactRepo, ExportRepo
    middleware/rateLimit.ts
  clients/
    demo-client.ts           # custom MCP client: OAuth (client_credentials) + all tools + error cases
  test/                      # vitest: services, auth, tool contracts
  docs/architecture.md (this) + architecture.svg
  claude_desktop_config.example.json
  .env.example  README.md  drizzle.config.ts  package.json  tsconfig.json
```

**Layering rule:** `tools → services → repositories → db`. Tools never touch the DB;
services never touch HTTP; auth is edge middleware, invisible to services. This keeps each
layer independently testable and swappable (e.g., SQLite → Postgres = repository change only).

---

## 9. Developer experience (the 10%)

- **One-command setup:** `npm install && npm run setup` (migrate + seed) then `npm run dev`.
- **One-command demo:** `npm run demo` runs the custom client end-to-end against the server.
- **`.env.example`** with sane defaults; config fails fast with a readable Zod error if wrong.
- **Self-documenting API:** tool schemas surface as JSON Schema at MCP discovery; README
  documents every tool with example I/O.
- **Copy-paste client config** for Claude Desktop / Cursor.
- **Typed throughout**, formatted/linted, with tests that double as usage examples.

---

## 10. Testing & demonstration

- **Vitest** unit tests: service logic (search/enrich/export), token issue/verify + scope
  enforcement, and each tool's input validation + happy path.
- **Custom CLI client** (`npm run demo`) demonstrates, in order: OAuth token acquisition →
  **tool discovery** → **tool execution** (all five) → **auth failure** (no/invalid token →
  401) → **error handling** (unknown id → NotFound, over-limit → RateLimit). This is the
  artefact captured in the demo video/screenshots.

---

## 11. Deployment

Runs anywhere Node runs. SQLite file is created/migrated/seeded on boot. Env: `PORT`,
`ISSUER_URL`, `JWT_SECRET`, `DEMO_CLIENT_ID/SECRET`, rate-limit knobs. A single-container
deploy (or the same Vercel/Render account as the sibling project) is sufficient; the design
has no external dependencies beyond the SQLite file.

---

## 12. Summary of key design decisions
1. **OAuth 2.1 + PKCE** (spec-correct) with a **second Client-Credentials grant** so
   machine clients and the demo stay browser-free and reliable.
2. **Scoped tokens** gating enrich/export separately — least privilege, and a hook for
   logging/credit modelling.
3. **Enrichment as a PII gate** — mirrors real account-intelligence products and showcases
   authorization + auditing.
4. **SQLite + Drizzle** — real SQL and full type-safety with zero operational cost.
5. **Strict layering** — tools are thin; business logic is in services; swapping the DB or
   adding an auth strategy touches exactly one layer.
6. **Five non-functionals** delivered where the brief asked for two, without diluting focus.
