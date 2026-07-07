# Example MCP Client Configuration

How to connect any MCP-compatible client to the Account Intelligence MCP server.

## Prerequisites
1. The server must be running:
   ```bash
   npm install
   npm run dev          # serves http://localhost:3000 , MCP endpoint: http://localhost:3000/mcp
   ```
2. Endpoint: **`http://localhost:3000/mcp`** (Streamable HTTP transport).
3. Auth is **OAuth 2.1 + PKCE**. Interactive clients get a browser consent screen on
   first connect (listing the `mcp:read` / `mcp:enrich` / `mcp:export` scopes); the token
   is then cached and reused.

> **Why `mcp-remote`?** Desktop clients (Claude Desktop, Cursor) speak MCP over **stdio**
> and their remote-connector UI requires **HTTPS**. `mcp-remote` is a tiny bridge: the
> client talks stdio to it, and it forwards to our local **HTTP** server and runs the
> OAuth 2.1 + PKCE flow. A production HTTPS deployment could be added as a native remote
> connector without the bridge.

---

## Claude Desktop

File (macOS): `~/Library/Application Support/Claude/claude_desktop_config.json`
File (Windows): `%APPDATA%\Claude\claude_desktop_config.json`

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

Then **fully quit and reopen** Claude Desktop (it reloads config on startup, and rewrites
this file while running — always edit it while the app is closed). The server appears under
**Settings → Connectors** and the 5 tools become available. First tool use opens the OAuth
consent screen.

---

## Cursor

File: `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (per-project)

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

Enable it in **Cursor → Settings → MCP**.

---

## VS Code / Windsurf / other stdio clients

Any client that supports MCP stdio servers uses the same bridge command:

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

---

## Custom CLI client (included)

The repo ships a scriptable client that authenticates with the **client_credentials**
grant (no browser) and exercises every tool plus the error paths:

```bash
npm run demo
```

Config it uses (from `.env` / defaults):

```
PUBLIC_URL=http://localhost:3000
DEMO_CLIENT_ID=demo-mcp-client
DEMO_CLIENT_SECRET=demo-mcp-secret
```

---

## Direct programmatic connection (SDK)

For your own code, connect with the MCP SDK's Streamable HTTP transport and a Bearer token:

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// 1) Get a token (machine-to-machine)
const tokenRes = await fetch("http://localhost:3000/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "client_credentials",
    client_id: "demo-mcp-client",
    client_secret: "demo-mcp-secret",
    scope: "mcp:read mcp:enrich mcp:export",
  }),
});
const { access_token } = await tokenRes.json();

// 2) Connect and call tools
const client = new Client({ name: "my-client", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("http://localhost:3000/mcp"), {
    requestInit: { headers: { Authorization: `Bearer ${access_token}` } },
  }),
);

const { tools } = await client.listTools();
const res = await client.callTool({
  name: "search_companies",
  arguments: { query: "AI", country: "Australia", limit: 10 },
});
```

---

## Authentication reference

| Grant | For | Notes |
|---|---|---|
| **Authorization Code + PKCE** | Interactive clients (Claude Desktop, Cursor) | Browser consent screen, token cached by `mcp-remote` in `~/.mcp-auth` |
| **Client Credentials** | Machine clients (CLI, CI, tests) | `client_id` + `client_secret`, no browser |

Scopes: `mcp:read` (search/details), `mcp:enrich` (reveal PII), `mcp:export` (CSV).

To force a fresh OAuth flow (e.g. for a demo recording):
```bash
pkill -f mcp-remote        # stop the running bridge processes
rm -rf ~/.mcp-auth         # clear cached tokens
```
Then reconnect — the consent screen appears again.

## Production note
Replace `http://localhost:3000` with your deployed **HTTPS** URL (and set a strong
`JWT_SECRET`). With HTTPS, native remote connectors can be used directly, without `mcp-remote`.
